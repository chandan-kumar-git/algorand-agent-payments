import type { Point, Report } from '../pay/plan'

const UA = { 'User-Agent': 'agent-payments-demo/1.0' }
export class ServiceError extends Error {}
const cache = new Map<string, unknown>()
async function json(url: string, who: string, limit = 6000) {
  if (cache.has(url)) return cache.get(url) as any
  for (let go = 0; go < 4; go++) {
    if (go) await new Promise(r => setTimeout(r, 450 * go))
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(limit), cache: 'no-store' }).catch(() => null)
    if (r && !r.ok && r.status < 500 && r.status !== 429) break
    const d = r?.ok ? await r.json().catch(() => null) : null
    // Wikipedia reports "too busy" inside a normal answer, so a 200 alone is not a success.
    if (d && !d.error) { if (cache.size > 300) cache.clear(); cache.set(url, d); return d }
  }
  throw new ServiceError(`${who} is too busy right now. Try again in a moment.`)
}
const STOP = new Set('a an and are as at be been but by can could did do does for from had has have how i in into is it its may more most not of on or our should so than that the their them then there these they this to was we were what when where which who why will with would you your about work works'.split(' '))
export const terms = (s: string) => (s.toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length > 1 && !STOP.has(w)).map(w => (w.length > 4 ? w.replace(/(ies|es|s)$/, '') : w))

/** The words that matter, in the visitor's own spelling: "How do solid-state batteries work?" becomes "solid-state batteries". */
export const topic = (q: string) => q.replace(/[?!"“”]/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase().replace(/[.,;:]/g, ''))).join(' ') || q

export interface Found { pages: { title: string; url: string }[] }
export async function search(question: string): Promise<Found> {
  const wiki = await json(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic(question))}&srlimit=5&srnamespace=0&format=json&formatversion=2`, 'Wikipedia')
  const pages = (wiki.query?.search ?? []).map((p: { title: string }) => ({ title: p.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}` }))
  if (!pages.length) throw new ServiceError('Search found nothing for that question.')
  return { pages }
}
type Work = { title?: string[]; DOI: string; 'is-referenced-by-count'?: number; issued?: { 'date-parts'?: (number | null)[][] } }
/** Slow but optional: a report without papers is still a report, so this never fails a run. */
export async function papers(question: string): Promise<Report['papers']> {
  const d = await json(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(topic(question))}&filter=type:journal-article&rows=12&select=title,DOI,is-referenced-by-count,issued`, 'Crossref', 11_000).catch(() => null), want = new Set(terms(question))
  return ((d?.message?.items ?? []) as Work[]).filter(p => p.title?.[0] && terms(p.title[0]).some(t => want.has(t)))
    .map(p => ({ title: p.title![0].replace(/<[^>]+>/g, ''), url: `https://doi.org/${p.DOI}`, year: p.issued?.['date-parts']?.[0]?.[0] ?? null, cited: p['is-referenced-by-count'] ?? 0 }))
    .sort((a, b) => b.cited - a.cited).slice(0, 4)
}
/** "Paper Money" the album is not an answer about money. */
export const artwork = (text: string, question: string) => { const kind = /\bis (?:an?|the)\b[^.]{0,80}?\b(album|song|single|film|movie|band|novel|episode|video game|television series)\b/i.exec(text.slice(0, 400))?.[1]; return !!kind && !question.toLowerCase().includes(kind.toLowerCase()) }
export interface Page { title: string; url: string; text: string }
export async function read(question: string, pages: Found['pages']): Promise<Page[]> {
  const pagesRead: Page[] = []
  for (const p of pages) { // one at a time, to stay a polite guest
    if (pagesRead.length === 3) break
    const d = await json(`https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(p.title)}&format=json&formatversion=2`, 'Wikipedia')
    const text = String(d.query?.pages?.[0]?.extract ?? '').split(/\n==+\s*(?:See also|References|Notes|External links|Further reading)\s*==+/)[0].slice(0, 40_000)
    if (text.length > 200 && !artwork(text, question)) pagesRead.push({ ...p, text })
  }
  if (!pagesRead.length) throw new ServiceError('The pages found had no readable text.')
  return pagesRead
}
export function sentences(text: string) {
  return text.split(/\n+/).filter(l => l && !/^=+.*=+$/.test(l.trim())).flatMap(l => l.split(/(?<=[a-z0-9)%"”][.!?])\s+(?=[A-Z0-9"“])/)).map(s => s.trim()).filter(s => s.length >= 60 && s.length <= 340 && /[.!?]["”)]?$/.test(s) && !/\{|\\/.test(s) && !/\b(?:No|vs|St|Dr|Mr|Mrs|Jr|Inc|etc|e\.g|i\.e)\.$/.test(s))
}
/** Picks sentences; it never writes new ones. */
export function summarise(question: string, pages: Page[], take = 6): { points: Point[]; count: number } {
  const want = new Set(terms(question)), all = pages.flatMap((p, source) => sentences(p.text).map((text, at) => ({ text, source, at, w: terms(text) })))
  if (!all.length) throw new ServiceError('No clear sentences were found.')
  const df = new Map<string, number>()
  for (const s of all) for (const w of new Set(s.w)) df.set(w, (df.get(w) ?? 0) + 1)
  const mid = (w: string) => { const f = (df.get(w) ?? 0) / all.length; return f > 0.02 && f < 0.35 ? 1 : 0.2 }
  const score = (s: (typeof all)[number]) => {
    const u = [...new Set(s.w)], hits = u.filter(w => want.has(w)).length
    return hits * 3 + u.reduce((n, w) => n + mid(w), 0) / Math.sqrt(u.length + 4) + (s.at === 0 ? 5 : s.at < 5 ? 1.5 : 0) - s.source * 1.2 - (/^(This|These|It|They|However|He|She|But|Such|In this|Here)\b/.test(s.text) ? 3 : 0)
  }
  const pool = all.map(s => ({ ...s, score: score(s) })).sort((a, b) => b.score - a.score), out: typeof pool = []
  for (const s of pool) {
    if (out.length === take) break
    if (out.filter(o => o.source === s.source).length >= Math.max(3, Math.ceil(take / pages.length))) continue
    const mine = new Set(s.w)
    if (out.some(o => { const same = o.w.filter(w => mine.has(w)).length; return same / Math.min(o.w.length, s.w.length) > 0.6 })) continue
    out.push(s)
  }
  return { points: out.sort((a, b) => a.source - b.source || a.at - b.at).map(({ text, source }) => ({ text, source })), count: all.length }
}
export function write(question: string, papers: Report['papers'], pages: Page[], sum: ReturnType<typeof summarise>): Report {
  const sources = pages.map(p => ({ title: p.title, url: p.url, words: p.text.split(/\s+/).length }))
  return { question, points: sum.points, sources, papers, read: sources.reduce((n, s) => n + s.words, 0), sentences: sum.count }
}
