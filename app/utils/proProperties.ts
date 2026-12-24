/**
 * Vocabulaire commun à la liste « Mes biens » et à la fiche d'un bien.
 *
 * Deux notions distinctes, à ne pas mélanger :
 * - la **visibilité** dans la recherche, qui dépend des logements (un logement non occupé
 *   suffit) et de l'identité du propriétaire, que l'API veut validée — c'est ce qui l'intéresse ;
 * - l'**état du bâtiment** (`property.status`), purement informatif.
 */

export type ListingState = 'incomplete' | 'online' | 'full' | 'pending'

interface UnitLike { unit_status: string }

/** `incomplete` : aucun logement (rien à publier) · `online` : au moins un logement non occupé · `full` : tout est occupé · `pending` : prêt, mais l'identité du propriétaire n'est pas encore validée. */
export function listingState(units: UnitLike[], ownerVerified = true): ListingState {
  if (!units.length) return 'incomplete'
  return units.some(u => u.unit_status !== 'occupied') ? (ownerVerified ? 'online' : 'pending') : 'full'
}

export const LISTING_LABEL: Record<ListingState, string> = {
  incomplete: 'Publication incomplète',
  online: 'Visible dans la recherche',
  full: 'Hors recherche',
  pending: 'Pas encore visible'
}

/** Explication courte, affichée sous le libellé. */
export const LISTING_HINT: Record<ListingState, string> = {
  incomplete: "aucun logement : ajoutez-en un pour apparaître dans la recherche",
  online: 'au moins un logement est libre',
  full: 'tous les logements sont occupés',
  pending: 'visible des locataires dès que votre identité sera validée'
}

export const LISTING_TONE: Record<ListingState, 'ok' | 'warn' | 'neutral'> = {
  incomplete: 'warn',
  online: 'ok',
  full: 'neutral',
  pending: 'warn'
}

/** Filtre de la liste, tel qu'il apparaît dans l'URL (`?statut=`). */
export const LISTING_FILTER: Record<string, ListingState> = {
  'en-ligne': 'online',
  'pas-encore-visible': 'pending',
  'hors-recherche': 'full',
  incomplet: 'incomplete'
}

/** État du bâtiment — mêmes mots dans la liste et dans le formulaire de la fiche. */
export const PROPERTY_STATUS_LABEL: Record<string, string> = {
  available: 'Disponible',
  occupied: 'Entièrement occupé',
  maintenance: 'En travaux'
}

/** État d'un logement (badge de la fiche et des listes). */
export const UNIT_STATUS_LABEL: Record<string, string> = {
  available: 'Libre',
  occupied: 'Occupé',
  notice_given: 'Préavis en cours',
  maintenance: 'En maintenance',
  coming_soon: 'Bientôt disponible'
}

/** Recherche plein texte de la liste : nom, quartier, ville. */
export function matchesPropertyQuery(p: { name: string; neighborhood?: { name: string } | null; city?: { name: string } | null }, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [p.name, p.neighborhood?.name, p.city?.name].some(f => (f ?? '').toLowerCase().includes(needle))
}

/** Photos sous le minimum demandé à la publication (5) : on prévient avant d'en retirer une. */
export const MIN_PROPERTY_PHOTOS = 5
export function photoRemovalWarning(currentCount: number): string | null {
  const after = currentCount - 1
  if (after >= MIN_PROPERTY_PHOTOS) return null
  if (after === 0) return "Le bien n'aura plus aucune photo : l'annonce s'affichera sans image."
  return `Il restera ${after} photo${after > 1 ? 's' : ''}, sous le minimum de ${MIN_PROPERTY_PHOTOS} demandé pour une annonce : elle recevra moins de demandes.`
}

const STATUS_IN_SUMMARY: Array<[string, string, string]> = [
  ['occupied', 'occupé', 'occupés'],
  ['available', 'libre', 'libres'],
  ['notice_given', 'en préavis', 'en préavis'],
  ['maintenance', 'en maintenance', 'en maintenance'],
  ['coming_soon', 'bientôt disponible', 'bientôt disponibles']
]

/** Les logements d'un bien en une ligne : « 1 logement, occupé », « 3 logements : 2 occupés, 1 libre ». */
export function unitsSummary(units: UnitLike[]): string {
  if (!units.length) return 'Aucun logement'
  const parts = STATUS_IN_SUMMARY
    .map(([status, one, many]) => ({ n: units.filter(u => u.unit_status === status).length, one, many }))
    .filter(p => p.n)
  if (units.length === 1) return ['1 logement', parts[0]?.one].filter(Boolean).join(', ')
  if (parts.length === 1 && parts[0]!.n === units.length) return `${units.length} logements, tous ${parts[0]!.many}`
  return [`${units.length} logements`, parts.map(p => `${p.n} ${p.n > 1 ? p.many : p.one}`).join(', ')].filter(Boolean).join(' : ')
}

interface PricedUnit extends UnitLike { price: string | number; nightly_price?: number | null; monthly_price?: number | null }

/** Loyers mensuels des logements occupés ; un logement loué seulement à la nuit n'y compte pas. */
export function monthlyRevenue(units: PricedUnit[]): number {
  return units
    .filter(u => u.unit_status === 'occupied')
    .reduce((sum, u) => sum + Number(u.monthly_price ?? (u.nightly_price != null ? 0 : u.price)), 0)
}

/** Prix d'un logement avec son unité ; sans tarif détaillé, le prix de base seul. */
export function unitPriceLabel(u: PricedUnit): string {
  const f = (n: number) => `${Math.round(n || 0).toLocaleString('fr-FR')} F`
  const parts = [
    u.monthly_price != null ? `${f(Number(u.monthly_price))} / mois` : '',
    u.nightly_price != null ? `${f(Number(u.nightly_price))} / nuit` : ''
  ].filter(Boolean)
  return parts.join(' · ') || f(Number(u.price))
}

/** Photo principale d'abord, puis l'ordre choisi. */
export function sortMedia<T extends { is_primary?: boolean | null; rank?: number | null }>(media: readonly T[]): T[] {
  return [...media].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary) || (a.rank ?? 0) - (b.rank ?? 0))
}
