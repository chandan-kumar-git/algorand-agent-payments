'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { explorer, MAX_QUESTION, SERVICES, TOTAL, usd, type Event, type Quote, type Report } from '../pay/plan'
import type { Lamp, Look } from './post'
import * as wal from './wallet'

type Step = { s: Lamp; note?: string; ms?: number }
type Phase = 'idle' | 'sign' | 'run' | 'settle' | 'done' | 'fail'
type Result = { mode: 'paid' | 'rehearsal'; round: number; ids: string[]; report: Report }
const BLANK: Step[] = SERVICES.map(() => ({ s: 'off' })), ASKS = ['How do solid-state batteries work?', 'Urban heat islands', 'History of paper money']
const WORD: Record<Lamp, string> = { off: 'Waiting', work: 'Working', ok: 'Done', bad: 'Failed' }

export function Desk() {
  const [q, setQ] = useState(ASKS[0]), [phase, setPhase] = useState<Phase>('idle'), [steps, setSteps] = useState(BLANK), [real, setReal] = useState(true), [breakIt, setBreak] = useState(false)
  const [res, setRes] = useState<Result | null>(null), [err, setErr] = useState<{ message: string; charged: string; ids?: string[] } | null>(null), [f, setF] = useState<wal.Funds | null>(null), [wmsg, setW] = useState(''), [busyW, setBusyW] = useState(false)
  const box = useRef<HTMLDivElement>(null), tags = useRef<(HTMLElement | null)[]>([]), post = useRef<{ set(l: Look): void; stop(): void } | null>(null), [flat, setFlat] = useState(false), out = useRef<HTMLElement>(null), kept = useRef<{ q: string; signed: string[] } | null>(null)
  const running = phase === 'sign' || phase === 'run' || phase === 'settle'
  const look: Look = { where: phase === 'run' || phase === 'settle' ? 'gate' : phase === 'done' ? 'desk' : 'home', lamps: steps.map(s => s.s), coins: real }, last = useRef(look); last.current = look
  useEffect(() => { let off = false; import('./post').then(m => { if (off || !box.current) return; post.current = m.makePost(box.current, tags.current); post.current.set(last.current) }).catch(() => setFlat(true)); return () => { off = true; post.current?.stop(); post.current = null } }, [])
  useEffect(() => { post.current?.set(last.current) }, [phase, steps, real])
  const refresh = useCallback(async (a: string) => setF(await wal.funds(a)), [])
  useEffect(() => { wal.resume().then(a => (a ? refresh(a) : undefined)).catch(() => {}) }, [refresh])
  useEffect(() => { if (phase === 'done') { const t = setTimeout(() => out.current?.focus({ preventScroll: true }), 50); return () => clearTimeout(t) } }, [phase])

  const guard = async (work: () => Promise<void>) => { setBusyW(true); setW(''); try { await work() } catch (e) { if (!wal.declined(e)) setW((e as Error).message?.slice(0, 160) || 'The wallet did not answer.') } setBusyW(false) }
  async function run(mode: 'paid' | 'rehearsal') {
    setRes(null); setErr(null); setSteps(BLANK); setReal(mode === 'paid')
    const post = (h?: HeadersInit) => fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ question: q, mode, breakAt: breakIt }) })
    let sentPay = false
    try {
      let r: Response
      if (mode === 'paid') {
        setPhase('sign'); let signed = kept.current?.q === q ? kept.current.signed : null
        if (!signed) { const ask = await post(); if (ask.status !== 402) throw new Error((await ask.json()).error); signed = await wal.sign((await ask.json() as { quote: Quote }).quote, f!.address); kept.current = { q, signed } }
        setPhase('run'); sentPay = true; r = await post({ 'X-Payment': JSON.stringify(signed) })
      } else { setPhase('run'); r = await post() }
      if (!r.ok || !r.body) { sentPay = false; kept.current = null; throw new Error((await r.json().catch(() => null))?.error ?? 'The site did not answer.') }
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '', over = false
      for (;;) {
        const { done, value } = await rd.read(); buf += value ?? ''; const lines = buf.split('\n'); buf = lines.pop()!
        for (const l of lines) if (l) {
          const e = JSON.parse(l) as Event
          if (e.t === 'step') setSteps(s => s.map((x, i) => (i === e.i ? { s: e.s === 'start' ? 'work' : 'ok', note: e.note, ms: e.ms } : x)))
          else if (e.t === 'pay') { if (e.s === 'sending') setPhase('settle') }
          else if (e.t === 'done') { over = true; kept.current = null; setRes(e); setPhase('done') }
          else { over = true; if (e.charged === 'no') kept.current = null; setSteps(s => s.map((x, i) => (i === e.at ? { s: 'bad' } : x))); setErr(e); setPhase('fail') }
        }
        if (done) break
      }
      if (!over) throw new Error('The connection dropped before the run finished.')
      if (mode === 'paid' && f) refresh(f.address).catch(() => {})
    } catch (e) {
      if (wal.declined(e)) { setPhase('idle'); return }
      setErr({ message: (e as Error).message || 'Something went wrong.', charged: sentPay ? 'unknown' : 'no' }); setPhase('fail')
    }
  }
  const state = phase === 'sign' ? 'Approve four payments in Pera' : phase === 'run' ? 'Payments held at the gate while the services work' : phase === 'settle' ? (real ? 'Gate opening: sending all four payments' : 'Asking TestNet to check all four payments') : phase === 'done' ? (res?.mode === 'paid' ? 'All four paid together' : 'Rehearsal finished. Nothing was paid') : phase === 'fail' ? (err?.charged === 'no' ? 'All four came back. Charged 0.00' : 'Payment not confirmed yet') : ''
  return (
    <>
      <section className="stage">
        <div className="copy">
          <h1><span>Four payments.</span> <span>All of them, or none.</span></h1>
          <p className="lede">Four small services answer your question, and each is paid on Algorand TestNet. If one fails, you pay nothing.</p>
          <form onSubmit={e => { e.preventDefault(); run(f && wal.ready(f) ? 'paid' : 'rehearsal') }}>
            <label htmlFor="q">Your question</label>
            <input id="q" value={q} maxLength={MAX_QUESTION} onChange={e => setQ(e.target.value)} disabled={running} autoComplete="off" required minLength={3} />
            <div className="asks">{ASKS.map(a => <button type="button" key={a} disabled={running} aria-pressed={a === q} onClick={() => setQ(a)}>{a}</button>)}</div>
            <div className="acts">
              {f && wal.ready(f) ? <><button className="go" disabled={running}>Pay {usd(TOTAL)} test USDC</button><button type="button" className="alt" disabled={running} onClick={() => run('rehearsal')}>Rehearse free</button></>
                : <><button className="go" disabled={running}>{running ? 'Running' : 'Rehearse free'}</button><a className="alt" href="#wallet">Pay with a wallet</a></>}
            </div>
            <label className="tick"><input type="checkbox" checked={breakIt} disabled={running} onChange={e => setBreak(e.target.checked)} />Make the summariser fail</label>
          </form>
          <p className="state" role="status" data-phase={phase}>{state || 'Test money only. A rehearsal needs no wallet.'}</p>
        </div>
        <div className="post" ref={box} role="img" aria-label="A machine with four glass tubes. One gate holds four payment capsules.">
          <ul className={flat ? 'tags flat' : 'tags'}>{SERVICES.map((s, i) => <li key={s.id} ref={el => { tags.current[i] = el }} data-s={steps[i].s}><b>{s.name}</b><span>{usd(s.micro)} USDC</span><em>{phase === 'idle' ? '' : steps[i].note ?? WORD[steps[i].s]}</em></li>)}</ul>
        </div>
      </section>
      <section className="result" ref={out} tabIndex={-1} aria-label="Result">
        {res ? <Finished r={res} steps={steps} /> : phase === 'fail' && err ? <div className="failed"><h2>{err.charged === 'no' ? 'Nothing was charged' : 'Check before you try again'}</h2><p>{err.message} {err.charged === 'no' ? 'The payments never left the gate, so there is nothing to refund.' : 'Trying the same question again reuses the payment you already signed, so you cannot pay twice.'}</p>{err.ids?.[0] && <a href={explorer(err.ids[0])}>See the payment on the explorer</a>}<button className="go" onClick={() => run(real ? 'paid' : 'rehearsal')}>Try again</button></div>
          : <Blank />}
      </section>
      <section className="wallet" id="wallet">
        <div><h2>Pay for real, with test money</h2><p>Use a Pera wallet set to TestNet. Your keys stay in the wallet, and one approval signs all four payments. They go back to the account that issues test USDC.</p>
          {f ? <p className="acct"><code>{f.address.slice(0, 6)}…{f.address.slice(-6)}</code><button className="link" disabled={busyW} onClick={() => guard(() => refresh(f.address))}>Check again</button><button className="link" onClick={() => { wal.leave(); setF(null) }}>Disconnect</button></p> : <button className="go" disabled={busyW} onClick={() => guard(async () => refresh(await wal.connect()))}>{busyW ? 'Opening Pera' : 'Connect Pera'}</button>}
          {wmsg && <p className="warn" role="alert">{wmsg}</p>}</div>
        <ol className="needs">
          <Need ok={!!f && f.algo >= 4000} name="A little test ALGO" has={f ? `${(f.algo / 1e6).toFixed(3)} free to spend` : 'For the network fee, 0.004'}><a href="https://lora.algokit.io/testnet/fund">Get test ALGO</a></Need>
          <Need ok={!!f && f.usdc !== null} name="Permission to hold test USDC" has={f ? (f.usdc !== null ? 'Set up' : 'One free-standing approval') : 'Algorand accounts opt in to each token'}>{f && f.usdc === null && <button className="link" disabled={busyW || f.algo < 101_000} onClick={() => guard(async () => { await wal.optIn(f.address); await refresh(f.address) })}>Set it up</button>}</Need>
          <Need ok={!!f && (f.usdc ?? 0) >= TOTAL} name={`${usd(TOTAL)} test USDC`} has={f?.usdc != null ? `${usd(f.usdc)} held` : 'Free from Circle, choose Algorand TestNet'}><a href="https://faucet.circle.com/">Get test USDC</a></Need>
        </ol>
      </section>
    </>
  )
}
function Need({ ok, name, has, children }: { ok: boolean; name: string; has: string; children?: React.ReactNode }) { return <li data-ok={ok}><i aria-hidden="true" /><div><b>{name}</b><span>{has}</span><span className="sr">{ok ? 'Ready' : 'Not ready'}</span></div>{!ok && children}</li> }
function Blank() { return <div className="blank"><h2>How it works</h2><ul><li><b>You sign once.</b> Your wallet binds four transfers into one group. The site holds the signed group and does not send it.</li><li><b>The services work first.</b> They search Wikipedia and Crossref, read the best pages, pick key sentences and put together a report.</li><li><b>Then the gate opens.</b> The group goes to TestNet, which accepts all four transfers or refuses all four.</li></ul></div> }
function Finished({ r, steps }: { r: Result; steps: Step[] }) {
  const { report: d } = r
  const save = () => { const md = `# ${d.question}\n\n${d.points.map(p => `- ${p.text} [${p.source + 1}]`).join('\n')}\n\n## Sources\n\n${d.sources.map((s, i) => `${i + 1}. [${s.title}](${s.url}), Wikipedia, CC BY-SA 4.0`).join('\n')}\n${d.papers.length ? `\n## Papers to read next\n\n${d.papers.map(p => `- [${p.title}](${p.url})${p.year ? `, ${p.year}` : ''}`).join('\n')}\n` : ''}`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = 'report.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
  return (
    <div className="done">
      <article><h2>{d.question}</h2>
        <ul className="points">{d.points.map((p, i) => <li key={i}>{p.text} <a href={d.sources[p.source].url} aria-label={`Source: ${d.sources[p.source].title}`}>{p.source + 1}</a></li>)}</ul>
        <h3>Sources</h3><ol className="srcs">{d.sources.map(s => <li key={s.url}><a href={s.url}>{s.title}</a> <span>{s.words.toLocaleString('en')} words</span></li>)}</ol>
        {d.papers.length > 0 && <><h3>Papers to read next</h3><ul className="srcs">{d.papers.map(p => <li key={p.url}><a href={p.url}>{p.title}</a> <span>{[p.year, `cited ${p.cited.toLocaleString('en')} times`].filter(Boolean).join(', ')}</span></li>)}</ul></>}
        <p className="fine">Sentences are quoted from Wikipedia under CC BY-SA 4.0. They were picked by a scoring rule, not written by a language model, so check the sources. <button className="link" onClick={save}>Save as a file</button></p></article>
      <aside><h2>{r.mode === 'paid' ? 'Receipt' : 'Rehearsal'}</h2>
        <table><tbody>{SERVICES.map((s, i) => <tr key={s.id}><th scope="row">{s.name}<span>{steps[i].note}{(steps[i].ms ?? 0) >= 100 && `, ${(steps[i].ms! / 1000).toFixed(1)} s`}</span></th><td>{r.ids[i] ? <a href={explorer(r.ids[i])}>{usd(s.micro)}</a> : usd(s.micro)}</td></tr>)}</tbody><tfoot><tr><th scope="row">{r.mode === 'paid' ? 'Paid in test USDC' : 'Would cost'}</th><td>{usd(TOTAL)}</td></tr>{r.mode === 'rehearsal' && <tr><th scope="row">Charged</th><td>0.00</td></tr>}</tfoot></table>
        <p className="fine">{r.mode === 'paid' ? `Confirmed together in TestNet block ${r.round.toLocaleString('en')}. Each amount links to its transaction.` : `TestNet checked the four payments as one group at block ${r.round.toLocaleString('en')} and found them valid. They were not signed or sent.`}</p></aside>
    </div>
  )
}
