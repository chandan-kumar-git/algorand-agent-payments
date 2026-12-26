import type { PeraWalletConnect } from '@perawallet/connect'
import { ALGOD, TOTAL, USDC, type Quote } from '../pay/plan'

let pera: PeraWalletConnect | null = null
async function wallet() { if (!pera) { const { PeraWalletConnect } = await import('@perawallet/connect'); pera = new PeraWalletConnect({ chainId: 416002 }) } return pera }
export interface Funds { address: string; algo: number; usdc: number | null }
/** Reads what the account holds, from the public TestNet node. */
export async function funds(address: string): Promise<Funds> {
  const r = await fetch(`${ALGOD}/v2/accounts/${address}`); if (!r.ok) throw new Error('TestNet did not answer. Try again.')
  const a = await r.json() as { amount: number; 'min-balance': number; assets?: { 'asset-id': number; amount: number }[] }, u = a.assets?.find(x => x['asset-id'] === USDC)
  return { address, algo: Math.max(0, a.amount - a['min-balance']), usdc: u ? u.amount : null }
}
export const ready = (f: Funds) => f.usdc !== null && f.usdc >= TOTAL && f.algo >= 4000
export async function connect() { const w = await wallet(), a = await w.connect(); return a[0] }
export async function resume() { if (!localStorage.getItem('PeraWallet.Wallet')) return null; return (await (await wallet()).reconnectSession())[0] ?? null }
export async function leave() { await (await wallet()).disconnect().catch(() => {}) }
async function node() { const a = (await import('algosdk')).default; return { a, c: new a.Algodv2('', ALGOD, '') } }
/** One free-standing transaction that lets the account hold test USDC. */
export async function optIn(address: string) {
  const { a, c } = await node(), txn = a.makeAssetTransferTxnWithSuggestedParamsFromObject({ sender: address, receiver: address, amount: 0, assetIndex: USDC, suggestedParams: await c.getTransactionParams().do() })
  const [s] = await (await wallet()).signTransaction([[{ txn }]]); await c.sendRawTransaction(s).do(); await a.waitForConfirmation(c, txn.txID(), 10)
}
export async function sign(quote: Quote, address: string) {
  const { a, c } = await node(), { buildGroup } = await import('../pay/group')
  if (quote.total !== TOTAL || quote.asset !== USDC || quote.items.reduce((n, i) => n + i.amount, 0) !== TOTAL) throw new Error('The quote does not match the listed prices, so nothing was signed.')
  const txns = buildGroup(quote, address, await c.getTransactionParams().do()), signed = await (await wallet()).signTransaction([txns.map(txn => ({ txn }))])
  return signed.map(s => a.bytesToBase64(s))
}
export const declined = (e: unknown) => /CLOSED|CANCELLED|rejected|cancel/i.test(`${(e as { data?: { type?: string } })?.data?.type} ${(e as Error)?.message}`)
