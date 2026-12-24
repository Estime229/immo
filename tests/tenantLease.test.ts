import { describe, expect, it } from 'vitest'
import type { LeaseInvoice, LeaseSummary } from '../app/types/tenant'
import { tenantInvoices, tenantLeaseView } from '../app/utils/tenantLease'

const NOW = new Date('2026-12-09T12:00:00')
const O = { landlord: 'Koffi Dossa' }
function inv(id: string, due: string, status: LeaseInvoice['status']): LeaseInvoice {
  return { id, amount: '60000.00', due_date: due, status } as LeaseInvoice
}
function lease(o: Partial<LeaseSummary> = {}): LeaseSummary {
  return {
    id: 'l1', status: 'active', signed_rent: '60000', deposit_amount: '120000', advance_target: '60000', prepaid_target: '0', start_date: '2026-10-01', end_date: null,
    auto_debit_enabled: false, contract_type: 'standard', tenant: { id: 't1' }, landlord: { id: 'o1' }, property: null, unit: null,
    signed_at_tenant: '2026-09-25T10:00:00', entry_paid_at: '2026-09-26', invoices: [], ...o
  } as LeaseSummary
}
/** Espaces fines des montants ramenées à des espaces simples. */
const plain = (s: string) => s.replace(/\s/g, ' ')

describe('« Ma location » : une phrase, une action', () => {
  it('bail reçu : à signer ; déjà signé : plus rien à faire', () => {
    const v = tenantLeaseView(lease({ status: 'pending_signature', signed_at_tenant: null, entry_paid_at: null }), O, NOW)
    expect(v).toMatchObject({ text: 'À vous de signer.', action: 'sign' })
    expect(tenantLeaseView(lease({ status: 'pending_signature', entry_paid_at: null }), O, NOW).action).toBeNull()
  })
  it('sans nom de propriétaire, la phrase commence par une majuscule', () => {
    expect(tenantLeaseView(lease({ status: 'draft', entry_paid_at: null }), { landlord: 'votre propriétaire' }, NOW).text).toBe('Votre propriétaire prépare votre bail.')
  })
  it('caution et avance : le total et la limite de 72 h, puis le délai dépassé', () => {
    const v = tenantLeaseView(lease({ status: 'signed', entry_paid_at: null, signed_at_tenant: '2026-12-08T10:00:00' }), O, NOW)
    expect(v.action).toBe('pay-entry')
    expect(plain(v.text)).toContain('180 000 FCFA')
    expect(v.hint).toContain('11 décembre')
    expect(tenantLeaseView(lease({ status: 'signed', entry_paid_at: null, signed_at_tenant: '2026-12-01T10:00:00' }), O, NOW).hint).toContain('72 h est passé')
  })
  it('loyers en retard : le total passe avant l’état des lieux à signer et le préavis', () => {
    const invoices = [inv('a', '2026-11-01', 'overdue'), inv('b', '2026-12-01', 'pending'), inv('c', '2027-01-01', 'pending')]
    const v = tenantLeaseView(lease({ invoices, renewal_intent: 'leave', planned_departure_date: '2027-02-01' }), { ...O, inventoryToSign: 'exit' }, NOW)
    expect(plain(v.text)).toBe('2 échéances en retard : 120 000 FCFA à payer.')
    expect(v.hint).toContain('1er février 2027')
    expect(v.action).toBe('pay-rent')
  })
  it('à jour : l’état des lieux à signer, sinon la prochaine échéance, sinon rien', () => {
    const invoices = [inv('c', '2027-01-01', 'pending')]
    expect(tenantLeaseView(lease({ invoices }), { ...O, inventoryToSign: 'entry' }, NOW).action).toBe('sign-inventory')
    expect(plain(tenantLeaseView(lease({ invoices }), O, NOW).text)).toBe('Prochaine échéance : 60 000 FCFA, le 1er janvier 2027.')
    expect(tenantLeaseView(lease({ invoices: [inv('d', '2026-12-01', 'paid')], next_billing_date: '2027-01-01' }), O, NOW)).toEqual({ text: "Rien à payer pour l'instant.", hint: 'Prochaine échéance le 1er janvier 2027.', action: null })
  })
  it('préavis : la date de départ, et l’échéance qui reste', () => {
    const v = tenantLeaseView(lease({ renewal_intent: 'leave', planned_departure_date: '2027-02-01', invoices: [inv('c', '2027-01-01', 'pending')] }), O, NOW)
    expect(v.text).toBe('Départ prévu le 1er février 2027.')
    expect(v.action).toBe('pay-rent')
  })
  it('terminé → support ; annulé avant signature ou impayé → chercher un logement', () => {
    expect(tenantLeaseView(lease({ status: 'terminated', end_date: '2026-11-30' }), { ...O, deposit: null }, NOW).action).toBe('support')
    expect(tenantLeaseView(lease({ status: 'terminated', entry_paid_at: null, signed_at_tenant: null }), O, NOW).action).toBe('search')
    expect(tenantLeaseView(lease({ status: 'terminated', entry_paid_at: null }), O, NOW).action).toBe('search')
  })
  it('échéances : à payer d’abord, la plus ancienne en tête, puis les plus récentes', () => {
    const list = [inv('p1', '2026-09-01', 'paid'), inv('n', '2027-01-01', 'pending'), inv('p2', '2026-10-01', 'paid'), inv('l', '2026-11-01', 'overdue')]
    expect(tenantInvoices(list, NOW).map(i => i.id)).toEqual(['l', 'n', 'p2', 'p1'])
  })
})
