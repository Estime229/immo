import { describe, expect, it } from 'vitest'
import { accountingFilename, accountingQuery, currentMonth, DEFAULT_REVENUE_ACCOUNT, REVENUE_ACCOUNTS } from '../app/utils/accountingExport'

describe('export comptable', () => {
  it('mois en cours à l\'heure locale, sur deux chiffres', () => {
    expect(currentMonth(new Date(2026, 0, 31, 23, 30))).toBe('2026-01')
    expect(currentMonth(new Date(2026, 11, 1, 0, 5))).toBe('2026-12')
  })

  it('nomme le fichier selon le format et le mois', () => {
    expect(accountingFilename('csv', '2026-11')).toBe('rapport-comptable-2026-11.csv')
    expect(accountingFilename('syscohada', '2026-11')).toBe('syscohada-2026-11.csv')
    expect(accountingFilename('pdf', '2026-11')).toBe('rapport-comptable-2026-11.pdf')
  })

  it('n\'envoie le compte de produit qu\'avec le format SYSCOHADA', () => {
    expect(accountingQuery('2026-11', 'syscohada', '706000')).toEqual({ month: '2026-11', format: 'syscohada', revenue_account: '706000' })
    expect(accountingQuery('2026-11', 'csv', '706000')).toEqual({ month: '2026-11', format: 'csv' })
    expect(accountingQuery('2026-11', 'syscohada')).toEqual({ month: '2026-11', format: 'syscohada' })
  })

  it('propose les deux comptes acceptés par l\'API, le défaut en premier', () => {
    expect(REVENUE_ACCOUNTS.map(a => a.value)).toEqual(['707300', '706000'])
    expect(REVENUE_ACCOUNTS[0]!.value).toBe(DEFAULT_REVENUE_ACCOUNT)
  })
})
