import { describe, expect, it } from 'vitest'
import type { RecoveryDossier } from '../app/types/recovery'
import { canRequestDossier, dossierForDebt, dossierLine } from '../app/utils/recovery'

const dossier = (over: Partial<RecoveryDossier> = {}): RecoveryDossier => ({
  id: 'd1', lease_id: 'l1', status: 'ready', created_at: '2026-12-24T10:00:00Z', fee: 2000, refunded: false,
  invoice_ids: ['a', 'b'], invoices_count: 2, total_arrears: 150000, download_url: '/pdf-jobs/d1/download', ...over
})
const inv = (id: string, status = 'overdue') => ({ id, status })
const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')

describe('dossier de recouvrement', () => {
  it('se demande dès qu’un loyer est impayé, jamais avant', () => {
    expect(canRequestDossier([], [inv('a')])).toBe(true)
    expect(canRequestDossier([], [inv('a', 'pending'), inv('b', 'paid')])).toBe(false)
    expect(canRequestDossier([], undefined)).toBe(false)
  })
  it('ne se repaie pas pour les mêmes loyers, dans n’importe quel ordre', () => {
    const due = [inv('b'), inv('a'), inv('c', 'paid')]
    expect(dossierForDebt([dossier()], due)?.id).toBe('d1')
    expect(canRequestDossier([dossier({ status: 'pending' })], due)).toBe(false)
  })
  it('se redemande si la dette a changé ou si le dernier a échoué', () => {
    expect(canRequestDossier([dossier()], [inv('a'), inv('b'), inv('c')])).toBe(true)
    expect(canRequestDossier([dossier()], [inv('a')])).toBe(true)
    expect(canRequestDossier([dossier({ status: 'failed' })], [inv('a'), inv('b')])).toBe(true)
  })
  it('ne regarde que le dernier dossier, comme l’API', () => {
    expect(canRequestDossier([dossier({ invoice_ids: ['a'] }), dossier()], [inv('a'), inv('b')])).toBe(true)
  })
  it('résume chaque dossier en une ligne', () => {
    expect(clean(dossierLine(dossier()))).toBe('2 loyers impayés · 150 000 FCFA')
    expect(clean(dossierLine(dossier({ invoices_count: 1, total_arrears: 75000 })))).toBe('1 loyer impayé · 75 000 FCFA')
    expect(clean(dossierLine(dossier({ status: 'failed', refunded: true })))).toBe('Pas préparé : 2 000 FCFA rendus sur votre solde.')
    expect(clean(dossierLine(dossier({ status: 'failed' })))).toBe('Pas préparé : 2 000 FCFA vont être rendus.')
    expect(dossierLine(dossier({ status: 'failed', fee: 0 }))).toBe("Le PDF n'a pas pu être préparé.")
  })
})
