import { describe, expect, it } from 'vitest'
import type { Deposit, DepositInvoice } from '../app/types/deposit'
import type { LeaseSummary } from '../app/types/tenant'
import { canClaim, canRelease, claimProblem, claimTotal, ownerDepositSituation, ownerDepositTodos, rentReason, tenantDepositSituation, tenantDepositTodos, tenantRefund } from '../app/utils/deposit'
import { exitDamages } from '../app/utils/inventories'
import { tenantLeaseView } from '../app/utils/tenantLease'

const NOW = new Date('2026-12-24T10:00:00Z')
const plain = (s: string) => s.replace(/\s/g, ' ')
const invoice = (id: string, amount: number, due: string): DepositInvoice => ({ id, title: 'Loyer', amount, due_date: due, status: 'overdue' })
function deposit(o: Partial<Deposit> = {}): Deposit {
  return {
    id: 'd1', lease_id: 'l1', viewer_role: 'landlord', status: 'claim_window', outcome: null, deposit_amount: 120000, unused_rent_amount: 0,
    lease_ended_at: '2026-12-20T10:00:00Z', inventory_deadline: '2027-01-04T22:59:59Z', claim_deadline: '2026-12-31T22:59:59Z', claim: null, unpaid_invoices: [],
    retained_amount: null, refunded_amount: null, decision_note: null, settled_at: null, unit: { id: 'u1', name: 'Studio C' }, property: null,
    tenant: { id: 't1', first_name: 'Awa', last_name: 'Bello' }, landlord: null, ...o
  }
}
const claim = (o = {}): Deposit['claim'] => ({ amount: 45000, reason: 'Porte cassée.', photo_count: 1, claimed_at: '2026-12-24T10:00:00Z', response_deadline: '2026-12-31T22:59:59Z', invoices: [], tenant_response: null, disputed_at: null, ...o })

describe('caution : une phrase, une action, de chaque côté', () => {
  it('état des lieux de sortie à signer, avec la date où le délai commence sans lui', () => {
    const d = deposit({ status: 'awaiting_inventory', claim_deadline: null })
    expect(ownerDepositSituation(d, 'Awa', NOW)).toMatchObject({ action: 'inventory' })
    expect(ownerDepositSituation(d, 'Awa', NOW).hint).toContain('4 janvier 2027')
    expect(tenantDepositSituation(d, {}, NOW).action).toBeNull()
    expect(tenantDepositSituation(d, { inventoryReady: true }, NOW).action).toBe('inventory')
  })
  it('délai du propriétaire : retenue possible jusqu’à la date, plus après', () => {
    expect(ownerDepositSituation(deposit(), 'Awa', NOW).action).toBe('claim')
    expect(plain(tenantDepositSituation(deposit(), {}, NOW).text)).toBe('Votre caution (120 000 FCFA) vous sera rendue après le 31 décembre 2026.')
    const late = new Date('2027-01-01T08:00:00Z')
    expect(canClaim(deposit(), late)).toBe(false)
    expect(ownerDepositSituation(deposit(), 'Awa', late)).toMatchObject({ action: null, hint: 'Le délai pour demander une retenue est passé.' })
  })
  it('retenue demandée : au locataire de répondre, le propriétaire attend', () => {
    const d = deposit({ status: 'claimed', claim: claim() })
    expect(tenantDepositSituation(d, {}, NOW).action).toBe('answer')
    expect(ownerDepositSituation(d, 'Awa', NOW).action).toBeNull()
  })
  it('désaccord : refus et silence ne se disent pas pareil', () => {
    expect(tenantDepositSituation(deposit({ status: 'disputed', claim: claim({ tenant_response: 'Déjà abîmée.' }) }), {}, NOW).hint).toContain('Votre refus est enregistré')
    expect(tenantDepositSituation(deposit({ status: 'disputed', claim: claim() }), {}, NOW).hint).toContain("pas répondu à temps")
  })
  it('réglée : ne dit jamais « rendue » quand tout est retenu, et compte les loyers d’avance', () => {
    const all = deposit({ status: 'settled', outcome: 'accepted', retained_amount: 120000, refunded_amount: 0, settled_at: '2026-12-24T10:00:00Z' })
    expect(tenantDepositSituation(all, {}, NOW)).toMatchObject({ text: 'La retenue couvre toute votre caution.', hint: '' })
    const part = deposit({ status: 'settled', outcome: 'decided', retained_amount: 20000, refunded_amount: 100000, unused_rent_amount: 60000, settled_at: '2026-12-24T10:00:00Z' })
    expect(tenantRefund(part)).toBe(160000)
    expect(plain(tenantDepositSituation(part, {}, NOW).hint)).toBe('160 000 FCFA sont arrivés sur votre solde. Retenue : 20 000 FCFA.')
    expect(ownerDepositSituation(deposit({ status: 'settled', outcome: 'no_claim', retained_amount: 0, refunded_amount: 120000 }), 'votre locataire', NOW).hint).toMatch(/^Votre locataire a reçu/)
    expect(canRelease(part)).toBe(false)
  })
})

describe('demande de retenue', () => {
  const nov = invoice('a', 60000, '2026-11-01T00:00:00Z')
  const dec = invoice('b', 60000, '2026-12-01T00:00:00Z')
  it('loyers seuls : ni motif ni photo exigés', () => {
    const c = { invoices: [nov, dec], other: 0, reason: '', photos: 0 }
    expect(claimTotal(c)).toBe(120000)
    expect(claimProblem(c, 120000)).toBe('')
    expect(rentReason([nov, dec])).toBe('Loyers impayés : 1er novembre 2026 et 1er décembre 2026.')
    expect(rentReason([nov])).toBe('Loyer impayé : 1er novembre 2026.')
  })
  it('dégâts : motif puis photo ; jamais plus que la caution', () => {
    expect(claimProblem({ invoices: [], other: 5000, reason: 'court', photos: 1 }, 120000)).toContain('Expliquez')
    expect(claimProblem({ invoices: [], other: 5000, reason: 'Porte de la chambre cassée', photos: 0 }, 120000)).toContain('photo')
    expect(claimProblem({ invoices: [], other: 5000, reason: 'Porte de la chambre cassée', photos: 1 }, 120000)).toBe('')
    expect(plain(claimProblem({ invoices: [nov, dec], other: 1, reason: 'Porte de la chambre cassée', photos: 1 }, 120000))).toContain('120 000 FCFA')
  })
})

describe('« À faire » des accueils', () => {
  it('chacun ne voit que ce qui l’attend', () => {
    const mine = deposit({ viewer_role: 'tenant', status: 'claimed', claim: claim() })
    expect(tenantDepositTodos([mine, deposit({ viewer_role: 'tenant' })])).toMatchObject([{ cta: 'Répondre', to: '/locataire/bail?lease=l1' }])
    expect(tenantDepositTodos([deposit({ status: 'claimed', claim: claim() })])).toEqual([])
    expect(ownerDepositTodos([mine, deposit()], NOW)).toMatchObject([{ cta: 'Voir', to: '/pro/baux/l1' }])
    expect(ownerDepositTodos([deposit({ status: 'awaiting_inventory' }), deposit({ status: 'claimed' }), deposit({ status: 'settled' })], NOW)).toHaveLength(1)
  })
})

describe('« Ma location », bail terminé', () => {
  const lease = { status: 'terminated', signed_at_tenant: '2026-01-01', entry_paid_at: '2026-01-02', end_date: '2026-12-20', deposit_amount: '120000', invoices: [] } as unknown as LeaseSummary
  it('caution inconnue : rien d’affirmé ; aucune : support ; sinon sa situation', () => {
    expect(tenantLeaseView(lease, { landlord: 'Koffi' }, NOW)).toMatchObject({ hint: '', action: null })
    expect(tenantLeaseView(lease, { landlord: 'Koffi', deposit: null }, NOW).action).toBe('support')
    expect(tenantLeaseView(lease, { landlord: 'Koffi', deposit: deposit({ status: 'claimed', claim: claim() }) }, NOW).action).toBe('answer-deposit')
    expect(tenantLeaseView(lease, { landlord: 'Koffi', inventoryToSign: 'exit', deposit: deposit({ status: 'awaiting_inventory' }) }, NOW).action).toBe('sign-inventory')
  })
})

describe('états des lieux comparés pour trancher', () => {
  it('garde la position et les photos de la sortie', () => {
    const entry = [{ name: 'Chambre', items: [{ name: 'Murs', state: 'good', comment: '' }, { name: 'Porte', state: 'good', comment: '' }] }]
    const exit = [{ name: 'Chambre', items: [{ name: 'Murs', state: 'good', comment: '' }, { name: 'Porte', state: 'damaged', comment: 'Fendue', photo_count: 2 }] }]
    expect(exitDamages(exit, entry)).toEqual([{ room: 'Chambre', item: 'Porte', from: 'good', to: 'damaged', comment: 'Fendue', photo_count: 2, origin: { ri: 0, ii: 1 } }])
  })
})
