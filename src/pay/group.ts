import algosdk from 'algosdk'
import { GENESIS, SERVICES, TOTAL, USDC, clean, type Quote } from './plan'

export async function quoteFor(question: string, payTo: string): Promise<Quote> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean(question)))), tag = [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('')
  return { network: 'algorand-testnet', asset: USDC, payTo, total: TOTAL, items: SERVICES.map(s => ({ service: s.id, amount: s.micro, note: `agent-payments/v1:${s.id}:${tag}` })) }
}
export function buildGroup(quote: Quote, sender: string, suggestedParams: algosdk.SuggestedParams) {
  const txns = quote.items.map(i => algosdk.makeAssetTransferTxnWithSuggestedParamsFromObject({ sender, receiver: quote.payTo, amount: i.amount, assetIndex: quote.asset, note: new TextEncoder().encode(i.note), suggestedParams }))
  return algosdk.assignGroupID(txns)
}
export class Refused extends Error {}
/** Checks that a signed group is exactly what was quoted, and nothing more. */
export function checkGroup(signed: Uint8Array[], quote: Quote) {
  const no = (why: string): never => { throw new Refused(why) }
  if (signed.length !== quote.items.length) no('The payment must hold exactly four transfers.')
  const dec = signed.map(b => { try { return algosdk.decodeSignedTransaction(b) } catch { return no('A transfer could not be read.') } })
  const first = dec[0].txn.sender.toString()
  dec.forEach((d, i) => {
    const t = d.txn, a = t.assetTransfer, want = quote.items[i]
    if (!d.sig && !d.msig && !d.lsig) no('A transfer is not signed.')
    if (t.type !== algosdk.TransactionType.axfer || !a) return no('A transaction is not a token transfer.')
    if (algosdk.bytesToBase64(t.genesisHash!) !== GENESIS) no('The payment is not for TestNet.')
    if (t.sender.toString() !== first) no('All four transfers must come from one account.')
    if (Number(a.assetIndex) !== quote.asset) no('The payment is not in test USDC.')
    if (a.receiver.toString() !== quote.payTo) no('A transfer goes to the wrong account.')
    if (Number(a.amount) !== want.amount) no('A transfer has the wrong amount.')
    if (a.closeRemainderTo || a.assetSender || t.rekeyTo) no('A transfer asks for more than a payment.')
    if (new TextDecoder().decode(t.note) !== want.note) no('The payment is for a different question.')
  })
  const got = dec.map(d => d.txn.group && algosdk.bytesToBase64(d.txn.group))
  const bare = signed.map(b => { const t = algosdk.decodeSignedTransaction(b).txn; t.group = undefined; return t })
  const id = algosdk.bytesToBase64(algosdk.computeGroupID(bare))
  if (got.some(g => g !== id)) no('The four transfers are not one group.')
  return { ids: dec.map(d => d.txn.txID()), sender: first }
}
/** The network's errors, in words a visitor can act on. */
export function plain(message: string) {
  if (/overspend|below min/i.test(message)) return 'This account needs a little test ALGO for the network fee.'
  if (/underflow on subtracting|balance.*below|insufficient/i.test(message)) return 'This account does not hold enough test USDC.'
  if (/missing from|not opted|must optin|asset.*missing/i.test(message)) return 'This account has not been set up to hold test USDC yet.'
  if (/txn dead|round.*outside/i.test(message)) return 'The signature expired. Sign again.'
  return 'TestNet refused the payment.'
}
