import algosdk from 'algosdk'
import { metric } from '@vercel/functions'
import { ALGOD, clean, ISSUER, MAX_QUESTION, TOTAL, type Event } from '../../../pay/plan'
import { buildGroup, checkGroup, plain, quoteFor, Refused } from '../../../pay/group'
import { papers, read, search, ServiceError, summarise, write } from '../../../services/run'

export const maxDuration = 60
const PAY_TO = process.env.PAY_TO && algosdk.isValidAddress(process.env.PAY_TO) ? process.env.PAY_TO : ISSUER
const algod = new algosdk.Algodv2('', ALGOD, '')
const { SimulateRequest, SimulateRequestTransactionGroup } = algosdk.modelsv2
const bad = (error: string, status = 400) => Response.json({ error }, { status })

// A light brake for each server instance, so one visitor cannot flood the free data sources.
const seen = new Map<string, number[]>()
function tooFast(ip: string) {
  const now = Date.now(), t = (seen.get(ip) ?? []).filter(x => now - x < 60_000); t.push(now); seen.set(ip, t)
  if (seen.size > 5000) seen.clear()
  return t.length > 12
}
async function simulate(txns: algosdk.SignedTransaction[], unsigned: boolean) {
  const r = await algod.simulateTransactions(new SimulateRequest({ allowEmptySignatures: unsigned, txnGroups: [new SimulateRequestTransactionGroup({ txns })] })).do()
  return { round: Number(r.lastRound), failure: r.txnGroups[0].failureMessage }
}
/** Was this exact transaction already confirmed? */
async function settled(id: string) { try { return Number((await algod.pendingTransactionInformation(id).do()).confirmedRound ?? 0) } catch { return 0 } }

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { question?: unknown; mode?: unknown; breakAt?: unknown } | null
  const question = typeof body?.question === 'string' ? clean(body.question) : ''
  if (question.length < 3) return bad('Type a question first.')
  if (question.length > MAX_QUESTION) return bad(`Keep the question under ${MAX_QUESTION} characters.`)
  const quote = await quoteFor(question, PAY_TO), rehearsal = body?.mode === 'rehearsal', header = req.headers.get('x-payment')
  if (!rehearsal && !header) return Response.json({ quote }, { status: 402 })
  if (tooFast(req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local')) return bad('Too many runs in a minute. Wait a moment.', 429)

  let signed: Uint8Array[] = [], ids: string[] = []
  if (!rehearsal) {
    try {
      const list = JSON.parse(header!) as unknown
      if (!Array.isArray(list) || list.length > 4 || !list.every(x => typeof x === 'string' && x.length < 2000)) throw new Refused('The payment could not be read.')
      signed = list.map(x => algosdk.base64ToBytes(x)); ids = checkGroup(signed, quote).ids
    } catch (e) { return bad(e instanceof Refused ? e.message : 'The payment could not be read.') }
  }
  const breakAt = body?.breakAt === true ? 2 : -1, enc = new TextEncoder(), began = Date.now()
  const stream = new ReadableStream({
    async start(out) {
      const say = (e: Event) => { try { out.enqueue(enc.encode(JSON.stringify(e) + '\n')) } catch { /* visitor left */ } }
      let at: number | null = null, sent = false, outcome = 'failed'
      const step = async <T,>(i: number, work: () => Promise<T> | T, note: (v: T) => string) => {
        at = i; const t = Date.now(); say({ t: 'step', i, s: 'start' })
        if (i === breakAt) { await new Promise(r => setTimeout(r, 700)); throw new ServiceError('The summariser was told to fail.') }
        const v = await work(); say({ t: 'step', i, s: 'done', note: note(v), ms: Date.now() - t }); return v
      }
      try {
        let paid = rehearsal ? 0 : await settled(ids[0])
        if (!rehearsal && !paid) { // Do not start work for a payment that cannot go through.
          say({ t: 'pay', s: 'checking' })
          const { failure } = await simulate(signed.map(s => algosdk.decodeSignedTransaction(s)), false)
          if (failure) throw new Refused(plain(failure))
        }
        const refs = papers(question)
        const found = await step(0, () => search(question), v => `${v.pages.length} pages found`)
        const pages = await step(1, () => read(question, found.pages), v => `${v.reduce((n, p) => n + p.text.split(/\s+/).length, 0).toLocaleString('en')} words`)
        const sum = await step(2, () => summarise(question, pages), v => `${v.points.length} of ${v.count} sentences`)
        const report = await step(3, async () => write(question, await refs, pages, sum), v => `${v.sources.length + v.papers.length} references`)
        at = null; say({ t: 'pay', s: 'sending' })
        if (rehearsal) {
          const txns = buildGroup(quote, ISSUER, await algod.getTransactionParams().do()), { round, failure } = await simulate(txns.map(txn => new algosdk.SignedTransaction({ txn })), true)
          if (failure) throw new Refused(plain(failure))
          say({ t: 'done', mode: 'rehearsal', round, ids: [], report })
        } else {
          if (!paid) {
            sent = true
            try { await algod.sendRawTransaction(signed).do() } catch (e) { if (!/already in ledger/i.test(String(e))) { if (/status 4\d\d/.test(String(e))) sent = false; throw e } }
            paid = Number((await algosdk.waitForConfirmation(algod, ids[0], 12)).confirmedRound)
          }
          say({ t: 'done', mode: 'paid', round: paid, ids, report })
        }
        outcome = 'done'
      } catch (e) {
        const known = e instanceof Refused || e instanceof ServiceError
        if (!known) console.error('run failed', e)
        say({ t: 'fail', at, charged: sent ? 'unknown' : 'no', ids: sent ? ids : undefined, message: known ? (e as Error).message : sent ? 'The payment was sent, but TestNet has not confirmed it yet.' : /status 4\d\d/.test(String(e)) ? plain(String(e)) : 'TestNet did not answer.' })
      }
      const mode = rehearsal ? 'rehearsal' : 'paid'
      metric('agent.run', 1, { mode, outcome }); metric('agent.run.ms', Date.now() - began, { mode, outcome })
      if (outcome === 'done' && !rehearsal) metric('agent.usdc_micro', TOTAL)
      try { out.close() } catch { /* already closed */ }
    },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } })
}
