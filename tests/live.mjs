// Signs a real group with a new, empty TestNet key and checks that the server refuses it before doing any work.
import algosdk from 'algosdk'
const url = process.argv[2] ?? 'http://localhost:9003', question = 'History of paper money', post = (h = {}) => fetch(`${url}/api/run`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ question, mode: 'paid' }) })
const { quote } = await (await post()).json(), me = algosdk.generateAccount(), c = new algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', ''), suggestedParams = await c.getTransactionParams().do()
const t = quote.items.map(i => algosdk.makeAssetTransferTxnWithSuggestedParamsFromObject({ sender: me.addr, receiver: quote.payTo, amount: i.amount, assetIndex: quote.asset, note: new TextEncoder().encode(i.note), suggestedParams })); algosdk.assignGroupID(t)
const r = await post({ 'X-Payment': JSON.stringify(t.map(x => algosdk.bytesToBase64(x.signTxn(me.sk)))) }); console.log(r.status, await r.text())
