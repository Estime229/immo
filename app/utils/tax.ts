import type { TaxDeadline, TaxDocumentKind, TaxDossier, TaxEntryKind, TaxItem } from '~/types/tax'

/** Logique pure de la page Impôts : ce qui reste à payer, les dates, les précisions utiles. */

/** Première année couverte par un barème. */
export const TAX_FIRST_YEAR = 2026

/** Années proposées, la plus récente d'abord. */
export function taxYears(currentYear: number): number[] {
  const last = Math.max(currentYear, TAX_FIRST_YEAR)
  return Array.from({ length: last - TAX_FIRST_YEAR + 1 }, (_, i) => last - i)
}

/** Année demandée dans l'adresse (`?annee=`), sinon l'année en cours. */
export function taxYearFromQuery(raw: unknown, currentYear: number): number {
  const years = taxYears(currentYear)
  const n = Number(raw)
  return years.includes(n) ? n : years[0]!
}

/** Les textes de l'API disent « Immo », « IRF », « TFU » et « bailleur » : la page parle comme le reste du site. */
export function taxText(text: string): string {
  return text
    .replace(/^IRF\s*[—–-]\s*/, 'Impôt sur les loyers\u00a0: ')
    .replace(/^TFU\s*[—–-]\s*/, 'Taxe foncière\u00a0: ')
    .replace(/\bImmo\b/g, 'Ekaaro')
    .replace(/\bbailleur/g, 'propriétaire')
}

/** Aide d'une date, en une phrase : le jour est déjà affiché à côté, « Avant le 10 février » serait répété. */
export function deadlineHelp(text: string): string {
  const first = taxText(text).replace(/^Avant le [^,:]+[,:]\s*/, '').split(/(?<=\.)\s/)[0]!
  return first.charAt(0).toUpperCase() + first.slice(1)
}

/** Le dossier a commencé : un bien compté, ou un montant ajouté. */
export function hasStarted(d: Pick<TaxDossier, 'items' | 'manual_entries'>): boolean {
  return d.items.some(i => i.included) || d.manual_entries.length > 0
}

/** Reste à payer, les deux impôts réunis ; `null` sans barème (jamais « 0 F » pour un montant inconnu). */
export function taxRemaining(d: Pick<TaxDossier, 'irf' | 'tfu'>): number | null {
  if (!d.irf || !d.tfu) return null
  return d.irf.remaining + d.tfu.remaining
}

export interface DeadlineGroups {
  next: TaxDeadline[]
  past: TaxDeadline[]
  done: TaxDeadline[]
}
/** À venir, passées sans être cochées, faites. Les dates sans objet (aucun loyer, aucun bien compté) sont laissées de côté. */
export function groupDeadlines(list: readonly TaxDeadline[]): DeadlineGroups {
  return {
    next: list.filter(d => d.status === 'upcoming'),
    past: list.filter(d => d.status === 'overdue'),
    done: list.filter(d => d.status === 'done')
  }
}

/** Date liée à un paiement (et non à une déclaration) : on peut alors dire combien on a payé. */
export function paymentKindOf(d: Pick<TaxDeadline, 'code' | 'tax'>): 'irf_paid' | 'tfu_paid' | null {
  if (d.code.endsWith('_statement')) return null
  return d.tax === 'irf' ? 'irf_paid' : 'tfu_paid'
}

/** Document à remettre à cette date, s'il y en a un. */
export function documentOf(code: string): TaxDocumentKind | null {
  if (code === 'irf_annual_statement') return 'rent-statement'
  if (code === 'tfu_premises_statement') return 'premises-statement'
  return null
}

/** D'où vient la taxe foncière d'un bien compté. */
export function tfuOrigin(item: Pick<TaxItem, 'tfu' | 'land_type'>): string {
  const land = item.land_type === 'unbuilt'
  if (item.tfu.notice_amount !== null) return "d'après votre avis"
  if (item.tfu.amount === null) return land ? 'valeur du terrain à indiquer' : 'valeur locative à indiquer'
  if (item.tfu.base_origin !== 'rental_value') return "d'après les loyers reçus"
  return land ? "d'après la valeur du terrain" : "d'après la valeur locative"
}

export interface TaxSuggestion {
  key: string
  text: string
  action: string
  open: 'settings' | 'tenants' | 'item'
  itemKey?: string
}
/** Ce qui rendrait l'estimation plus juste. Une seule ligne pour tous les locataires, et une seule par bien. */
export function taxSuggestions(d: Pick<TaxDossier, 'missing_info' | 'items'>): TaxSuggestion[] {
  const out: TaxSuggestion[] = []
  const has = (code: string) => d.missing_info.some(m => m.code === code)
  for (const m of d.missing_info) {
    const item = d.items.find(i => i.key === m.target)
    if (!item || out.some(s => s.itemKey === item.key)) continue
    const base = { key: item.key, itemKey: item.key, open: 'item', action: 'Indiquer' } as const
    if (m.code === 'rental_value_unknown') out.push({ ...base, text: `La valeur ${item.land_type === 'unbuilt' ? '' : 'locative '}de «\u00a0${item.name}\u00a0», souvent écrite sur l'avis d'imposition.` })
    else if (m.code === 'city_unknown') out.push({ ...base, text: `Le taux de taxe foncière de «\u00a0${item.name}\u00a0», dont la ville n'est pas connue.` })
  }
  if (has('tenant_withholding_unknown')) out.push({ key: 'tenants', open: 'tenants', action: 'Répondre', text: "Un de vos locataires est-il une entreprise qui retient l'impôt sur le loyer\u00a0?" })
  if (has('taxpayer_type_unknown')) out.push({ key: 'settings', open: 'settings', action: 'Répondre', text: 'Louez-vous en tant que particulier ou entreprise\u00a0?' })
  return out
}

export const ENTRY_LABELS: Record<TaxEntryKind, string> = {
  irf_paid: 'Impôt sur les loyers payé',
  tfu_paid: 'Taxe foncière payée',
  rent_income: 'Loyer reçu hors d\'Ekaaro',
  withholding: 'Impôt retenu par un locataire',
  tfu_paid_by_tenant: 'Taxe foncière payée par un locataire',
  tfu_notice: 'Avis de taxe foncière'
}

/** « 12 % », « 4,5 % ». */
export function percent(rate: number): string {
  return `${rate.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}\u00a0%`
}

/** Taux saisi à la main, virgule acceptée. `null` : vide ; `undefined` : illisible ou hors de 0 à 100. */
export function parseRate(raw: string): number | null | undefined {
  const text = raw.trim().replace('%', '').trim().replace(',', '.')
  if (!text) return null
  const n = Number(text)
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : undefined
}

/** Montant saisi (« 150 000 »). `null` : vide ou nul. */
export function parseAmount(raw: string): number | null {
  const n = Number(raw.replace(/\D/g, ''))
  return n > 0 ? n : null
}
