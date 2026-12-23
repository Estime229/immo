import type { LeaseSummary } from '../types/tenant'
import { displayName } from './displayName'
import { frDate } from './dates'

/**
 * Registre des loyers du propriétaire, tiré des échéances de ses baux. Tous les chiffres de la page
 * Comptabilité en sortent : tuiles, graphique, tableau et export ne peuvent pas se contredire.
 *
 * Un loyer payé est rangé au jour de son paiement (comme les statistiques et les impôts de l'API),
 * un loyer non payé au jour où il est dû. La caution, l'avance et les séjours n'y sont pas.
 */
export type RentStatus = 'paid' | 'overdue' | 'expected'

export interface RentRow {
  id: string
  leaseId: string
  /** Jour qui range la ligne dans une période (`AAAA-MM-JJ`). */
  day: string
  due: string
  paidOn: string | null
  tenantId: string
  tenant: string
  propertyId: string
  property: string
  unit: string
  amount: number
  status: RentStatus
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Une date simple reste telle quelle ; un horodatage passe à l'heure locale. */
const localDay = (v: string) => (v.length === 10 ? v : isoDay(new Date(v)))

/** Sans bien : le logement ou le bien a été supprimé, ses loyers comptent toujours. */
export const NO_PROPERTY = 'sans-bien'

export function rentRows(leases: readonly LeaseSummary[]): RentRow[] {
  const rows: RentRow[] = []
  for (const l of leases) {
    for (const inv of l.invoices ?? []) {
      const amount = Number(inv.amount)
      if (!Number.isFinite(amount) || inv.status === 'cancelled' || inv.status === 'refunded') continue
      const status: RentStatus = inv.status === 'paid' ? 'paid' : inv.status === 'overdue' ? 'overdue' : 'expected'
      const due = localDay(inv.due_date)
      const paidOn = status === 'paid' && inv.paid_at ? localDay(inv.paid_at) : null
      rows.push({
        id: inv.id, leaseId: l.id, due, paidOn, amount, status,
        day: paidOn ?? due,
        tenantId: l.tenant_id ?? l.tenant.id,
        tenant: `${l.tenant.first_name ?? ''} ${l.tenant.last_name ?? ''}`.trim() || 'Locataire',
        propertyId: l.property?.id ?? NO_PROPERTY,
        property: displayName(l.property?.name) || 'Bien supprimé',
        unit: displayName(l.unit?.name)
      })
    }
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day) || a.tenant.localeCompare(b.tenant, 'fr'))
}

/* ---- Périodes ---- */
export const DEFAULT_PERIOD = '12-mois'

export interface PeriodOption { value: string; label: string }
/** Périodes courantes, puis chaque année qui a des loyers. */
export function periodOptions(rows: readonly RentRow[], now: Date): PeriodOption[] {
  const years = new Set(rows.map(r => r.day.slice(0, 4)))
  years.add(String(now.getFullYear()))
  return [
    { value: DEFAULT_PERIOD, label: '12 derniers mois' },
    { value: '3-mois', label: '3 derniers mois' },
    { value: 'mois', label: 'Ce mois-ci' },
    ...[...years].filter(y => Number(y) <= now.getFullYear()).sort().reverse().map(y => ({ value: y, label: `Année ${y}` }))
  ]
}

export interface Period { from: string; to: string; months: string[] }
/** Du premier jour du premier mois au dernier jour du dernier. L'année en cours s'arrête au mois en cours. */
export function periodRange(value: string, now: Date): Period {
  const year = now.getFullYear(), month = now.getMonth()
  let first = new Date(year, month - 11, 1), last = new Date(year, month, 1)
  if (value === 'mois') first = new Date(year, month, 1)
  else if (value === '3-mois') first = new Date(year, month - 2, 1)
  else if (/^\d{4}$/.test(value)) {
    first = new Date(Number(value), 0, 1)
    if (Number(value) < year) last = new Date(Number(value), 11, 1)
  }
  const months: string[] = []
  for (const d = new Date(first); d <= last; d.setMonth(d.getMonth() + 1)) months.push(isoDay(d).slice(0, 7))
  return { from: isoDay(first), to: isoDay(new Date(last.getFullYear(), last.getMonth() + 1, 0)), months }
}

export interface LedgerFilter { propertyId: string; tenantId: string }
export function matchRows(rows: readonly RentRow[], f: LedgerFilter): RentRow[] {
  return rows.filter(r => (!f.propertyId || r.propertyId === f.propertyId) && (!f.tenantId || r.tenantId === f.tenantId))
}
export function inPeriod(rows: readonly RentRow[], p: Pick<Period, 'from' | 'to'>): RentRow[] {
  return rows.filter(r => r.day >= p.from && r.day <= p.to)
}

/* ---- Totaux ---- */
export interface LedgerTotals {
  received: number
  overdue: number
  overdueCount: number
  expected: number
  /** Part reçue sur ce qui aurait dû l'être, en % ; `null` si rien n'était dû. */
  rate: number | null
}
export function ledgerTotals(rows: readonly RentRow[]): LedgerTotals {
  const sum = (s: RentStatus) => rows.reduce((t, r) => (r.status === s ? t + r.amount : t), 0)
  const received = sum('paid'), overdue = sum('overdue')
  // Arrondi vers le bas : jamais « 100 % » tant qu'il manque un loyer.
  return { received, overdue, overdueCount: rows.filter(r => r.status === 'overdue').length, expected: sum('expected'), rate: received + overdue ? Math.floor((received / (received + overdue)) * 100) : null }
}

export interface MonthTotals { month: string; received: number; overdue: number }
export function byMonth(rows: readonly RentRow[], months: readonly string[]): MonthTotals[] {
  return months.map((month) => {
    const t = ledgerTotals(rows.filter(r => r.day.startsWith(month)))
    return { month, received: t.received, overdue: t.overdue }
  })
}

export interface GroupTotals extends LedgerTotals { id: string; name: string; count: number }
/** Totaux par bien ou par locataire, du plus gros montant reçu au plus petit. */
export function groupRows(rows: readonly RentRow[], by: 'property' | 'tenant'): GroupTotals[] {
  const groups = new Map<string, RentRow[]>()
  for (const r of rows) {
    const id = by === 'property' ? r.propertyId : r.tenantId
    groups.set(id, [...(groups.get(id) ?? []), r])
  }
  return [...groups].map(([id, list]) => ({ id, name: list[0]![by], count: list.length, ...ledgerTotals(list) }))
    .sort((a, b) => b.received - a.received || b.overdue - a.overdue || a.name.localeCompare(b.name, 'fr'))
}

/* ---- Graphique ---- */
/** Graduations rondes, de 0 au-dessus du maximum (quatre intervalles au plus). */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0]
  const rough = max / 4, pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= rough)!
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}
/** Étiquette d'axe : en entier sous le million, sinon « 1,5 M », un seul style par axe. */
export function axisLabel(n: number, max: number): string {
  if (max < 1_000_000) return n.toLocaleString('fr-FR').replace(/\s/g, '\u00a0')
  return n ? `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}\u00a0M` : '0'
}

/* ---- Export ---- */
export const RENT_STATUS_LABEL: Record<RentStatus, string> = { paid: 'Payé', overdue: 'En retard', expected: 'Attendu' }

/** Entre guillemets si besoin. Un texte qui commence comme une formule est neutralisé : un tableur l'exécuterait. */
function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value).replace('.', ',')
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
const frDay = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
/** Fichier pour Excel en français : point-virgule, dates JJ/MM/AAAA, accents lisibles (marque UTF-8 en tête). */
export function rentCsv(rows: readonly RentRow[]): string {
  const lines: (string | number)[][] = [
    ['Échéance', 'Payé le', 'Locataire', 'Bien', 'Logement', 'Montant (FCFA)', 'Statut'],
    ...rows.map(r => [frDay(r.due), frDay(r.paidOn), r.tenant, r.property, r.unit, r.amount, RENT_STATUS_LABEL[r.status]])
  ]
  return `\uFEFF${lines.map(l => l.map(csvCell).join(';')).join('\r\n')}\r\n`
}
/** « loyers-2026-residence-etoile.csv » : la période, puis ce qui est filtré. */
export function rentCsvName(period: string, ...names: string[]): string {
  const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${['loyers', period, ...names].map(slug).filter(Boolean).join('-')}.csv`
}

export function monthLabel(month: string, style: 'short' | 'long' = 'short'): string {
  return frDate(`${month}-01T12:00:00`, style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' })
}
