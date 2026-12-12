import type { AccountingFormat } from '../composables/usePdf'

/**
 * Export comptable du mois (`GET /pdf/accounting`), partagé par l'espace pro et
 * l'admin. Logique pure, testée dans tests/accountingExport.test.ts.
 */

/** Compte de produit des écritures SYSCOHADA (`revenue_account`). */
export type RevenueAccount = '707300' | '706000'

/** Compte appliqué par l'API quand rien n'est précisé. */
export const DEFAULT_REVENUE_ACCOUNT: RevenueAccount = '707300'

export const REVENUE_ACCOUNTS: Array<{ value: RevenueAccount; label: string; hint: string }> = [
  { value: '707300', label: '707300 · Locations', hint: 'Par défaut, quand la location s\'ajoute à une autre activité.' },
  { value: '706000', label: '706000 · Services vendus', hint: 'Quand la location est votre activité principale.' }
]

export const ACCOUNTING_FORMATS: Array<{ value: AccountingFormat; label: string; hint: string }> = [
  { value: 'html', label: 'Aperçu', hint: 'Affiché sur cette page' },
  { value: 'csv', label: 'CSV', hint: 'Pour un tableur' },
  { value: 'syscohada', label: 'SYSCOHADA', hint: 'Écritures comptables, en CSV' },
  { value: 'pdf', label: 'PDF', hint: 'Fichier à archiver' }
]

export const ACCOUNTING_ACTION_LABEL: Record<AccountingFormat, string> = {
  html: 'Afficher l\'aperçu',
  csv: 'Télécharger le CSV',
  syscohada: 'Télécharger le CSV SYSCOHADA',
  pdf: 'Générer le PDF'
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** Mois en cours au format `AAAA-MM`, à l'heure locale : borne haute du sélecteur de mois. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
}

/** Nom du fichier téléchargé, daté du mois exporté. */
export function accountingFilename(format: Exclude<AccountingFormat, 'html'>, month: string): string {
  if (format === 'syscohada') return `syscohada-${month}.csv`
  return `rapport-comptable-${month}.${format === 'pdf' ? 'pdf' : 'csv'}`
}

/** Paramètres de `GET /pdf/accounting` : le compte de produit ne concerne que le format SYSCOHADA. */
export function accountingQuery(month: string, format: AccountingFormat, revenueAccount?: RevenueAccount): Record<string, string> {
  const query: Record<string, string> = { month, format }
  if (format === 'syscohada' && revenueAccount) query.revenue_account = revenueAccount
  return query
}
