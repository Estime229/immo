import type { LandlordBookingSummary } from '../types/landlordBookings'
import type { LeaseSummary } from '../types/tenant'
import { hostAmounts } from './bookings'
import { displayName } from './displayName'
import { frDate } from './dates'

/**
 * Registre du propriétaire : les échéances de ses baux et ses séjours payés. Tous les chiffres de la
 * page Comptabilité en sortent : tuiles, graphique, tableau et export ne peuvent pas se contredire.
 *
 * Un loyer payé est rangé au jour de son paiement (comme les statistiques et les impôts de l'API),
 * un loyer non payé au jour où il est dû, un séjour au jour où il a été réservé et payé. La caution
 * et l'avance n'y sont pas.
 */
export type RowKind = 'rent' | 'stay'
export type RentStatus = 'paid' | 'overdue' | 'expected'

export interface RentRow {
  id: string
  kind: RowKind
  /** Page du bail ou du séjour. */
  to: string
  /** Jour qui range la ligne dans une période (`AAAA-MM-JJ`). */
  day: string
  /** Échéance du loyer, ou arrivée du séjour. */
  due: string
  /** Départ du séjour. */
  until: string | null
  paidOn: string | null
  tenantId: string
  tenant: string
  propertyId: string
  property: string
  unit: string
  /** Ce qui revient au propriétaire : réduction et parrainage déduits pour un séjour. */
  amount: number
  /** Part du séjour qu'Ekaaro retient encore : comptée comme attendue, pas comme reçue. */
  held: number
  status: RentStatus
  /** Séjour annulé tard : seule la première nuit est gardée. */
  cancelled: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Une date simple reste telle quelle ; un horodatage passe à l'heure locale. */
const localDay = (v: string) => (v.length === 10 ? v : isoDay(new Date(v)))

/** Ni bien ni logement : ils ont été supprimés, leurs loyers comptent toujours. */
export const NO_PROPERTY = 'sans-bien'
type Named = { id: string; name: string } | null | undefined
/** Où : le bien et le logement ; un logement sans bien parent se range sous son propre nom. */
function placeOf(property: Named, unit: Named): Pick<RentRow, 'propertyId' | 'property' | 'unit'> {
  if (property) return { propertyId: property.id, property: displayName(property.name) || 'Bien', unit: displayName(unit?.name) }
  if (unit) return { propertyId: `logement-${unit.id}`, property: displayName(unit.name) || 'Logement', unit: '' }
  return { propertyId: NO_PROPERTY, property: 'Bien supprimé', unit: '' }
}
const personName = (p: { first_name?: string | null; last_name?: string | null } | null | undefined) => `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Locataire'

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
        id: inv.id, kind: 'rent', to: `/pro/baux/${l.id}`, due, until: null, paidOn, amount, held: 0, status, cancelled: false,
        day: paidOn ?? due,
        tenantId: l.tenant_id ?? l.tenant.id,
        tenant: personName(l.tenant),
        ...placeOf(l.property, l.unit)
      })
    }
  }
  return rows
}

/**
 * Séjours payés. Annulé : seulement ce que le propriétaire a gardé (rien si tout a été remboursé). L'API ne
 * joint pas le nom du bien : `propertyNames` le donne par identifiant.
 */
export function stayRows(bookings: readonly LandlordBookingSummary[], propertyNames: ReadonlyMap<string, string>): RentRow[] {
  const rows: RentRow[] = []
  for (const b of bookings) {
    const cancelled = b.status === 'cancelled'
    if (b.status === 'pending_payment' || (cancelled && !b.cancelled_at)) continue
    const { paid, net, received } = hostAmounts(b)
    // Annulation : le parrain garde sa récompense pour la part non remboursée, elle reste donc déduite.
    const kept = cancelled ? Math.max(0, paid - Number(b.refunded_amount ?? paid)) : paid
    const amount = cancelled ? Math.round(paid > 0 ? kept * (net / paid) : 0) : net
    if (!Number.isFinite(amount) || amount <= 0) continue
    const day = localDay(b.created_at ?? b.check_in)
    const propertyId = b.unit?.property_id
    const name = propertyId ? propertyNames.get(propertyId) : undefined
    rows.push({
      id: b.id, kind: 'stay', to: `/pro/reservations/${b.id}`, day, paidOn: day,
      due: b.check_in.slice(0, 10), until: b.check_out.slice(0, 10),
      amount, held: cancelled ? 0 : Math.max(0, net - received), status: 'paid', cancelled,
      tenantId: b.tenant_id, tenant: personName(b.tenant),
      // Nom du bien inconnu (statistiques en échec) : celui du logement en tient lieu, une seule fois.
      ...placeOf(propertyId ? { id: propertyId, name: name ?? b.unit?.name ?? '' } : null, propertyId && !name ? null : b.unit)
    })
  }
  return rows
}

/** Du plus récent au plus ancien. */
export function sortRows(rows: readonly RentRow[]): RentRow[] {
  return [...rows].sort((a, b) => b.day.localeCompare(a.day) || a.tenant.localeCompare(b.tenant, 'fr'))
}

/** « 22 loyers et 3 séjours », « 1 séjour ». */
export function countLabel(rows: readonly Pick<RentRow, 'kind'>[]): string {
  const stays = rows.filter(r => r.kind === 'stay').length, rents = rows.length - stays
  const part = (n: number, word: string) => (n ? `${n} ${word}${n > 1 ? 's' : ''}` : '')
  return [part(rents, 'loyer'), part(stays, 'séjour')].filter(Boolean).join(' et ')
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

export interface LedgerFilter { propertyId: string; tenantId: string; kind?: RowKind | '' }
export function matchRows(rows: readonly RentRow[], f: LedgerFilter): RentRow[] {
  return rows.filter(r => (!f.propertyId || r.propertyId === f.propertyId) && (!f.tenantId || r.tenantId === f.tenantId) && (!f.kind || r.kind === f.kind))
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
  /** Part des loyers reçue sur ce qui aurait dû l'être, en % ; `null` si rien n'était dû. Un séjour est payé d'avance : le compter l'embellirait. */
  rate: number | null
}
export function ledgerTotals(rows: readonly RentRow[]): LedgerTotals {
  const sum = (s: RentStatus, kind?: RowKind) => rows.reduce((t, r) => (r.status === s && (!kind || r.kind === kind) ? t + r.amount - r.held : t), 0)
  const received = sum('paid'), overdue = sum('overdue'), rents = sum('paid', 'rent')
  const held = rows.reduce((t, r) => t + r.held, 0)
  // Arrondi vers le bas : jamais « 100 % » tant qu'il manque un loyer.
  return { received, overdue, overdueCount: rows.filter(r => r.status === 'overdue').length, expected: sum('expected') + held, rate: rents + overdue ? Math.floor((rents / (rents + overdue)) * 100) : null }
}

export interface MonthTotals { month: string; received: number; overdue: number }
export function byMonth(rows: readonly RentRow[], months: readonly string[]): MonthTotals[] {
  return months.map((month) => {
    const t = ledgerTotals(rows.filter(r => r.day.startsWith(month)))
    return { month, received: t.received, overdue: t.overdue }
  })
}

export interface GroupTotals extends LedgerTotals { id: string; name: string; count: string }
/** Totaux par bien ou par locataire, du plus gros montant reçu au plus petit. */
export function groupRows(rows: readonly RentRow[], by: 'property' | 'tenant'): GroupTotals[] {
  const groups = new Map<string, RentRow[]>()
  for (const r of rows) {
    const id = by === 'property' ? r.propertyId : r.tenantId
    groups.set(id, [...(groups.get(id) ?? []), r])
  }
  return [...groups].map(([id, list]) => ({ id, name: list[0]![by], count: countLabel(list), ...ledgerTotals(list) }))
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

export const rowStatus = (r: Pick<RentRow, 'status' | 'cancelled'>) => (r.cancelled ? 'Annulé, première nuit gardée' : RENT_STATUS_LABEL[r.status])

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
    ['Type', 'Échéance ou arrivée', 'Départ', 'Payé le', 'Locataire', 'Bien', 'Logement', 'Montant (FCFA)', 'Reçu (FCFA)', 'Statut'],
    ...rows.map(r => [r.kind === 'stay' ? 'Séjour' : 'Loyer', frDay(r.due), frDay(r.until), frDay(r.paidOn), r.tenant, r.property, r.unit, r.amount, r.status === 'paid' ? r.amount - r.held : 0, rowStatus(r)])
  ]
  return `\uFEFF${lines.map(l => l.map(csvCell).join(';')).join('\r\n')}\r\n`
}
/** « comptabilite-2026-residence-etoile.csv » : la période, puis ce qui est filtré. */
export function rentCsvName(period: string, ...names: string[]): string {
  const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${['comptabilite', period, ...names].map(slug).filter(Boolean).join('-')}.csv`
}

export function monthLabel(month: string, style: 'short' | 'long' = 'short'): string {
  return frDate(`${month}-01T12:00:00`, style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' })
}
