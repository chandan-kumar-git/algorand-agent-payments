import algosdk from 'algosdk'
import { beforeAll, describe, expect, it } from 'vitest'
import { GENESIS, ISSUER, SERVICES, TOTAL, type Quote } from '../src/pay/plan'
import { buildGroup, checkGroup, plain, quoteFor } from '../src/pay/group'
import { artwork, sentences, summarise, topic } from '../src/services/run'

const sp = (hash = GENESIS) => ({ fee: 1000, minFee: 1000, flatFee: true, firstValid: 1000, lastValid: 2000, genesisID: 'testnet-v1.0', genesisHash: algosdk.base64ToBytes(hash) })
const me = algosdk.generateAccount(), other = algosdk.generateAccount(); let q: Quote
const sign = (t: algosdk.Transaction[], a = me) => t.map(x => x.signTxn(a.sk))
beforeAll(async () => { q = await quoteFor('How do solid-state batteries work?', ISSUER) })
describe('payment group', () => {
  it('quotes the listed prices', () => { expect(q.total).toBe(TOTAL); expect(q.items.reduce((n, i) => n + i.amount, 0)).toBe(70_000); expect(q.items).toHaveLength(SERVICES.length) })
  it('accepts exactly what was quoted', () => { const r = checkGroup(sign(buildGroup(q, me.addr.toString(), sp())), q); expect(r.ids).toHaveLength(4); expect(r.sender).toBe(me.addr.toString()) })
  it('ignores spacing in the question but not its words', async () => { expect(await quoteFor('  How do  solid-state batteries work? ', ISSUER)).toEqual(q); const o = await quoteFor('Something else', ISSUER); expect(() => checkGroup(sign(buildGroup(q, me.addr.toString(), sp())), o)).toThrow('different question') })
  const change = (f: (q: Quote) => Quote) => () => checkGroup(sign(buildGroup(f(structuredClone(q)), me.addr.toString(), sp())), q)
  it('refuses a lower price', () => expect(change(c => { c.items[3].amount = 1; return c })).toThrow('wrong amount'))
  it('refuses another receiver', () => expect(change(c => ({ ...c, payTo: other.addr.toString() }))).toThrow('wrong account'))
  it('refuses another token', () => expect(change(c => ({ ...c, asset: 5 }))).toThrow('not in test USDC'))
  it('refuses a missing transfer', () => expect(change(c => ({ ...c, items: c.items.slice(0, 3) }))).toThrow('exactly four'))
  it('refuses another network', () => expect(() => checkGroup(sign(buildGroup(q, me.addr.toString(), sp('wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8='))), q)).toThrow('not for TestNet'))
  it('refuses four loose payments', () => expect(() => checkGroup(sign(buildGroup(q, me.addr.toString(), sp()).map(t => { t.group = undefined; return t })), q)).toThrow('not one group'))
  it('refuses unsigned and mixed groups', () => {
    const t = buildGroup(q, me.addr.toString(), sp()); expect(() => checkGroup(t.map(txn => algosdk.encodeUnsignedSimulateTransaction(txn)), q)).toThrow('not signed')
    const a = sign(t), b = sign(buildGroup(q, other.addr.toString(), sp()), other); expect(() => checkGroup([a[0], a[1], b[2], a[3]], q)).toThrow('one account')
  })
  it('explains network errors', () => { expect(plain('overspend (account')).toMatch(/ALGO/); expect(plain('underflow on subtracting 10000 from sender amount 0')).toMatch(/USDC/); expect(plain('asset 10458941 missing from ABC')).toMatch(/set up/) })
})
describe('summariser', () => {
  it('searches for the topic, not the question words', () => { expect(topic('How do solid-state batteries work?')).toBe('solid-state batteries'); expect(topic('What is it?')).toBe('What is it?') })
  const text = '== Heading ==\nA solid-state battery uses a solid electrolyte to move ions between its two electrodes. It was cheap. The lithium in a solid-state battery can be packed more densely than in a liquid cell, which raises energy density.\nBakeries in the town of Example sell many kinds of bread and cake to passing visitors every day.'
  it('skips albums and films unless asked for', () => { const t = 'Paper Money is the second studio album by the band Montrose.'; expect(artwork(t, 'History of paper money')).toBe(true); expect(artwork(t, 'Paper Money album')).toBe(false); expect(artwork('A battery is a device that stores energy.', 'battery')).toBe(false) })
  it('drops headings and fragments', () => expect(sentences(text)).toHaveLength(3))
  it('only returns sentences that are in the page', () => { const r = summarise('solid state battery', [{ title: 'x', url: '', text }], 2); expect(r.points).toHaveLength(2); r.points.forEach(p => expect(text).toContain(p.text)); expect(r.points.map(p => p.text).join()).not.toMatch(/Bakeries/) })
})
