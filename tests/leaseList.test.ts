import { describe, expect, it } from 'vitest'
import { isClosedLease, landlordLeaseLine, sortLeasesForLandlord } from '../app/utils/leaseList'
import type { LeaseInvoice, LeaseSummary } from '../app/types/tenant'

const NOW = new Date('2026-12-23T10:00:00')
const lease = (id: string, extra: Partial<LeaseSummary> = {}) => ({
  id, status: 'active', signed_rent: '75000.00', deposit_amount: '150000.00', start_date: '2026-10-01', end_date: null, auto_debit_enabled: false, contract_type: 'standard',
  tenant: { id: 't' }, landlord: { id: 'p' }, property: null, unit: null, entry_paid_at: '2026-10-01', signed_at_tenant: '2026-09-30T10:00:00', invoices: [], ...extra
}) as unknown as LeaseSummary
const inv = (due_date: string, status: string) => ({ id: due_date, amount: '75000.00', due_date, status }) as unknown as LeaseInvoice

describe('ligne d\'un bail pour le propriétaire', () => {
  it('un loyer en retard passe devant tout le reste, préavis compris', () => {
    const one = landlordLeaseLine(lease('a', { invoices: [inv('2026-12-01', 'overdue')] }), NOW)
    expect(one).toMatchObject({ text: 'Loyer en retard', tone: 'danger', rank: 0 })
    expect(one.detail.replace(/\s/g, ' ')).toBe('75 000 F à recevoir')
    expect(landlordLeaseLine(lease('b', { renewal_intent: 'leave', planned_departure_date: '2027-03-01', invoices: [inv('2026-11-01', 'overdue'), inv('2026-12-01', 'overdue')] }), NOW).text).toBe('2 échéances en retard')
  })
  it('échéance passée, pas encore comptée en retard par le serveur : attendue, jamais « à jour »', () => {
    expect(landlordLeaseLine(lease('a', { invoices: [inv('2026-12-20', 'pending')] }), NOW)).toMatchObject({ text: 'Loyer attendu depuis le 20 déc.', tone: 'warn' })
    expect(landlordLeaseLine(lease('a', { invoices: [inv('2026-12-01', 'paid'), inv('2027-01-01', 'pending')] }), NOW).text).toBe('Loyer à jour')
  })
  it('dit la suite à donner avant et après le bail', () => {
    expect(landlordLeaseLine(lease('a', { status: 'draft' }), NOW).text).toBe('Brouillon')
    expect(landlordLeaseLine(lease('a', { status: 'signed', entry_paid_at: null, signed_at_tenant: '2026-12-01T10:00:00' }), NOW).text).toBe('Caution et avance impayées')
    expect(landlordLeaseLine(lease('a', { status: 'signed', entry_paid_at: null, signed_at_tenant: '2026-12-23T09:00:00' }), NOW).text).toBe('Attend la caution et l\'avance')
    expect(landlordLeaseLine(lease('a', { renewal_intent: 'leave', planned_departure_date: '2027-03-01' }), NOW).text).toBe('Départ le 1er mars 2027')
  })
  it('trie : retards, à faire, en attente, à jour', () => {
    const list = [lease('ajour'), lease('attente', { status: 'pending_signature', signed_at_tenant: null, entry_paid_at: null }), lease('brouillon', { status: 'draft' }), lease('retard', { invoices: [inv('2026-12-01', 'overdue')] })]
    expect(sortLeasesForLandlord(list, NOW).map(l => l.id)).toEqual(['retard', 'brouillon', 'attente', 'ajour'])
  })
  it('sépare les baux finis', () => {
    expect(isClosedLease(lease('a', { status: 'terminated' }))).toBe(true)
    expect(isClosedLease(lease('a'))).toBe(false)
  })
})
