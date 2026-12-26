export const SERVICES = [
  { id: 'search', name: 'Search', does: 'Finds pages', micro: 10_000 },
  { id: 'reader', name: 'Reader', does: 'Reads the best three pages', micro: 20_000 },
  { id: 'summary', name: 'Summariser', does: 'Picks the key sentences', micro: 10_000 },
  { id: 'writer', name: 'Report writer', does: 'Puts the report together', micro: 30_000 },
] as const
export type ServiceId = (typeof SERVICES)[number]['id']
export const TOTAL = SERVICES.reduce((n, s) => n + s.micro, 0)
export const USDC = 10_458_941
export const ALGOD = 'https://testnet-api.algonode.cloud'
export const GENESIS = 'SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI='
/** The account that issues test USDC. Payments go back to it, so nobody keeps them and the site needs no key. */
export const ISSUER = 'VETIGP3I6RCUVLVYNDW5UA2OJMXB5WP6L6HJ3RWO2R37GP4AVETICXC55I'
export const MAX_QUESTION = 160
export const usd = (micro: number) => (micro / 1e6).toFixed(2)
export const explorer = (id: string) => `https://lora.algokit.io/testnet/transaction/${id}`
export const clean = (q: string) => q.replace(/\s+/g, ' ').trim()

/** What the server asks for in its 402 answer. */
export interface Quote { network: 'algorand-testnet'; asset: number; payTo: string; total: number; items: { service: ServiceId; amount: number; note: string }[] }
export interface Point { text: string; source: number }
export interface Report { question: string; points: Point[]; sources: { title: string; url: string; words: number }[]; papers: { title: string; url: string; year: number | null; cited: number }[]; read: number; sentences: number }
export type Event =
  | { t: 'step'; i: number; s: 'start' | 'done'; note?: string; ms?: number }
  | { t: 'pay'; s: 'checking' | 'sending' }
  | { t: 'done'; mode: 'paid' | 'rehearsal'; round: number; ids: string[]; report: Report }
  | { t: 'fail'; at: number | null; message: string; charged: 'no' | 'unknown'; ids?: string[] }
