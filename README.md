<div align="center">

<img src="docs/screenshots/running.webp" alt="Agent Payments: four capsules have passed one gate and reached the four services" width="100%">

# Agent Payments on Algorand

**Four services answer your question. Each is paid in test USDC, in one group that goes through whole or not at all.**

[Live site](https://algorand-agent-payments.vercel.app)

</div>

## What it does

| Service | Work it does | Price |
|---|---|---|
| Search | Finds pages on Wikipedia | 0.01 |
| Reader | Reads the best three | 0.02 |
| Summariser | Picks the key sentences | 0.01 |
| Report writer | Puts them together with sources and papers from Crossref | 0.03 |

- **Rehearse free:** no wallet needed. The services do the real work, and TestNet checks the four payments as a group without sending them.
- **Pay with a wallet:** connect Pera on TestNet and approve once. The receipt links to all four transactions.
- **All or none:** tick *Make the summariser fail* to see the payments come back.

<img src="docs/screenshots/settled.webp" alt="A finished report beside its rehearsal receipt" width="100%">

## How a paid run works

1. The browser asks for a report. The server answers `402 Payment Required` with a quote.
2. The wallet signs four transfers bound into one [atomic group](https://dev.algorand.co/concepts/transactions/atomic-txn-groups/).
3. The browser sends the signed group in an `X-Payment` header. The server checks the amounts, receiver, token, network, question and signatures, and asks TestNet whether the group would succeed.
4. The services do their work.
5. Only then does the server send the group. If a service failed, it is never sent.

This follows the idea of [x402](https://x402.org), but it is not a full implementation of that protocol.

## Good to know

- TestNet only. Test tokens have no value.
- The site holds no private key. Payments go to the account that issues test USDC, unless `PAY_TO` is set to another address that can hold it.
- You trust the server to run the services before it sends the group. A smart contract would be needed to remove that trust.
- Reports quote sentences chosen by a scoring rule. No language model is used.

## Run it

```bash
npm install
npm run dev      # http://localhost:9003
npm test
node tests/live.mjs   # signs with an empty throwaway account and shows the refusal
```

```
src/pay        prices, the payment group and its checks
src/services   search, reader, summariser, report writer
src/app/api    the 402 endpoint
src/ui         the 3D tube post (three.js), form, wallet and receipt
```
