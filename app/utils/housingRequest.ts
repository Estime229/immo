import type { HousingRequestCriteria } from '../types/tenant'
import type { OpenHousingRequestsFilters } from '../composables/useHousingRequestsApi'
import { frDate } from './dates'

/**
 * Même enum que les tarifs (`LeaseBillingFrequency`). Une demande ne porte en pratique que `daily`
 * ou `monthly` (voir REQUEST_RENTAL_CHOICES) : ils s'affichent sous le nom de l'offre (LEXIQUE.md).
 */
export const REQUEST_FREQUENCY_LABEL: Record<string, string> = {
  daily: 'Séjour', weekly: 'À la semaine', monthly: 'Location', quarterly: 'Au trimestre', semi_annual: 'Au semestre', annual: "À l'année"
}

/** Choix proposés au locataire — la ville et la fréquence sont les deux seuls filtres des propriétaires. */
export const REQUEST_RENTAL_CHOICES = [
  { value: 'monthly', label: 'Location' },
  { value: 'daily', label: 'Séjour' },
  { value: '', label: 'Peu importe' }
] as const

/** « Location à Fidjrossè », « Séjour à Cotonou » ; `full` ajoute la ville au quartier. Sans lieu ni formule : `fallback`. */
export function requestTitle(r: HousingRequestCriteria, fallback: string, full = false): string {
  const formula = r.desired_billing_frequency ? REQUEST_FREQUENCY_LABEL[r.desired_billing_frequency] : undefined
  const places = [r.neighborhood?.name, r.city?.name].filter(Boolean)
  const where = full ? places.join(', ') : places[0]
  if (where) return `${formula ?? 'Logement'} à ${where}`
  return full && formula ? formula : fallback
}

/** Réponses reçues sur une demande, vues par le locataire dans sa liste. */
export function requestState(r: { status: string; response_count: number }): { text: string; tone: 'ok' | 'neutral' } {
  const n = r.response_count
  if (r.status !== 'open') return { text: 'Fermée', tone: 'neutral' }
  return n ? { text: `${n} proposition${n > 1 ? 's' : ''} reçue${n > 1 ? 's' : ''}`, tone: 'ok' } : { text: 'Pas encore de proposition', tone: 'neutral' }
}

/** Critères d'une demande en lignes « libellé : valeur » ; les libellés des référentiels sont fournis par l'appelant. */
export function requestCriteria(r: HousingRequestCriteria, labels: { unitType?: string; furnished?: string } = {}): { label: string; value: string }[] {
  const date = r.move_in_date ? frDate(r.move_in_date.length === 10 ? `${r.move_in_date}T12:00:00` : r.move_in_date, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const out = [
    { label: 'Formule', value: r.desired_billing_frequency ? (REQUEST_FREQUENCY_LABEL[r.desired_billing_frequency] ?? r.desired_billing_frequency) : 'Peu importe' },
    { label: 'Où', value: [r.neighborhood?.name, r.city?.name].filter(Boolean).join(', ') || 'Non précisé' },
    { label: 'Budget', value: requestBudgetLabel(r) ?? 'Non précisé' },
    { label: 'Emménagement', value: date || 'Non précisé' }
  ]
  if (labels.unitType) out.push({ label: 'Type de logement', value: labels.unitType })
  if (labels.furnished) out.push({ label: 'Ameublement', value: labels.furnished })
  if (r.min_bedrooms) out.push({ label: 'Chambres', value: `${r.min_bedrooms} au moins` })
  return out
}

function fcfa(n: number) {
  return `${Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ')} F`
}

export function requestBudgetLabel(r: Pick<HousingRequestCriteria, 'budget_min' | 'budget_max'>): string | null {
  const min = r.budget_min ? Number(r.budget_min) : null
  const max = r.budget_max ? Number(r.budget_max) : null
  if (min && max) return `${fcfa(min)} – ${fcfa(max)}`
  if (max) return `jusqu'à ${fcfa(max)}`
  if (min) return `à partir de ${fcfa(min)}`
  return null
}

export interface RequestFormInput {
  description: string
  budgetMin: string
  budgetMax: string
  moveInDate: string
  minBedrooms: string
}

/**
 * Contrôles que l'API ne fait pas (vérifié en live, Lot 47) : un budget
 * minimum supérieur au maximum et une date d'emménagement passée étaient
 * acceptés tels quels. La longueur maximale (2000) est celle de l'API.
 */
export function validateRequestForm(f: RequestFormInput, todayIso: string): string | null {
  const d = f.description.trim()
  if (!d) return 'Décrivez ce que vous cherchez.'
  if (d.length > 2000) return 'La description ne peut pas dépasser 2000 caractères.'
  for (const [label, v] of [['Budget minimum', f.budgetMin], ['Budget maximum', f.budgetMax], ['Chambres minimum', f.minBedrooms]] as const) {
    const t = v.replace(/\s/g, '')
    if (t && !/^\d+$/.test(t)) return `${label} : saisissez un nombre entier.`
  }
  const min = Number(f.budgetMin.replace(/\s/g, '') || 0)
  const max = Number(f.budgetMax.replace(/\s/g, '') || 0)
  if (min && max && min > max) return 'Le budget minimum dépasse le budget maximum.'
  if (f.moveInDate && f.moveInDate < todayIso) return "La date d'emménagement est déjà passée."
  return null
}

/** Position d'un logement par rapport au budget d'une demande — aide le propriétaire à choisir quoi proposer. */
export function budgetFit(price: number, r: Pick<HousingRequestCriteria, 'budget_min' | 'budget_max' | 'desired_billing_frequency'>): 'in' | 'above' | 'below' | null {
  // Budget « à la nuit » contre un prix affiché qui est un loyer mensuel : comparaison sans objet.
  if (r.desired_billing_frequency && r.desired_billing_frequency !== 'monthly') return null
  const min = r.budget_min ? Number(r.budget_min) : null
  const max = r.budget_max ? Number(r.budget_max) : null
  if (min === null && max === null) return null
  if (max !== null && price > max) return 'above'
  if (min !== null && price < min) return 'below'
  return 'in'
}

/**
 * Destination d'une notification d'après ses métadonnées — seules les clés
 * vérifiées en live sont reconnues : `housing_request_id` (réponse à une
 * demande, Lot 47) et `visitId` (toutes les étapes d'une visite, Lot 48 —
 * notée en camelCase par l'API, contrairement au reste). Une visite concerne
 * les deux espaces : la destination dépend de l'espace où l'on se trouve.
 */
export function notificationTarget(n: { metadata?: Record<string, unknown> | null }, space: 'locataire' | 'pro' | 'artisan' = 'locataire'): string | null {
  const m = n.metadata ?? {}
  // Interventions et partenariats d'artisans (Lot 54, snake_case) — avant les clés génériques ci-dessous.
  if (typeof m.artisan_request_id === 'string') return space === 'artisan' ? `/artisan/missions?request=${m.artisan_request_id}` : `/pro/artisans?request=${m.artisan_request_id}`
  if (typeof m.partnership_id === 'string') return space === 'artisan' ? '/artisan/partenaires' : '/pro/artisans?tab=partenariats'
  // `response_id` : un propriétaire a répondu au locataire. Sans lui, c'est l'annonce d'une nouvelle demande aux propriétaires (#39).
  if (typeof m.housing_request_id === 'string') return `/${typeof m.response_id === 'string' ? 'locataire' : 'pro'}/demandes/${m.housing_request_id}`
  if (typeof m.visitId === 'string') return `/${space}/visites/${m.visitId}`
  // Réservation payée, récompense de parrainage… (Lot 49, `bookingId` en camelCase lui aussi).
  if (typeof m.bookingId === 'string') return `/${space}/reservations/${m.bookingId}`
  // Bail (envoi, signature, paiement d'entrée, préavis, résiliation) et état des lieux (Lot 50, camelCase aussi).
  if (typeof m.leaseId === 'string') return space === 'pro' ? `/pro/baux/${m.leaseId}` : `/locataire/bail?lease=${m.leaseId}`
  if (typeof m.inventoryId === 'string') return `/${space}/edl?inventory=${m.inventoryId}`
  // Candidature retenue ou non (Lot 51) — pour un candidat écarté, l'id est celui de la candidature retenue : côté locataire, la liste ouvre la page si elle est à lui, sinon elle reste affichée.
  if (typeof m.requestId === 'string') return space === 'pro' ? `/pro/candidatures/${m.requestId}` : `/${space}/candidatures?request=${m.requestId}`
  // Mandats (Lot 53, snake_case cette fois) : plus de lien, la page Mandats est retirée de l'espace
  // propriétaire (version limitée aux propriétaires, voir `ProNavItem.hidden` dans utils/proNav.ts).
  // La notification se marque lue sans mener nulle part. Équipe (`memberId`/`teamId`) : espace pro seulement.
  if (typeof m.mandate_id === 'string') return null
  if (typeof m.memberId === 'string' || typeof m.teamId === 'string') return '/pro/equipe'
  // Lot 55 : message reçu (snake_case, avec une `url` du back-office qui n'existe pas ici), signalement, recharge.
  if (typeof m.conversation_id === 'string') return `/${space}/messages?conversation=${m.conversation_id}`
  if (typeof m.signalId === 'string') return space === 'artisan' ? null : `/${space}/signalements/${m.signalId}`
  if (typeof m.transactionId === 'string') return space === 'artisan' ? '/artisan/facturation' : `/${space}/wallet`
  return null
}

export function daysAgoLabel(iso: string, now: Date = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return "aujourd'hui"
  if (days === 1) return 'hier'
  if (days < 30) return `il y a ${days} jours`
  const months = Math.floor(days / 30)
  return `il y a ${months} mois`
}

/** Unités déjà proposées par le propriétaire sur une demande, et conversation ouverte avec le locataire. */
export interface AnsweredEntry {
  unitIds: string[]
  conversationId: string | null
}

/** Regroupe par demande les propositions renvoyées par l'API (#34) — elles suivent le propriétaire d'un appareil à l'autre. */
export function answeredFromResponses(responses: { housing_request_id: string; unit_id: string; conversation_id: string | null }[]): Record<string, AnsweredEntry> {
  const out: Record<string, AnsweredEntry> = {}
  for (const r of responses) {
    const prev = out[r.housing_request_id] ?? { unitIds: [], conversationId: null }
    out[r.housing_request_id] = {
      unitIds: prev.unitIds.includes(r.unit_id) ? prev.unitIds : [...prev.unitIds, r.unit_id],
      conversationId: prev.conversationId ?? r.conversation_id
    }
  }
  return out
}

/** Critères de la page « Demandes » de l'espace pro, tels qu'écrits dans l'URL (chaîne vide = pas de filtre). */
export interface OpenRequestCriteria {
  city: string
  neighborhood: string
  unitType: string
  frequency: string
  bedrooms: string
  furnished: string
  rent: string
}

/** Clé d'URL de chaque critère (`?ville=…&chambres=2`). */
export const OPEN_REQUEST_QUERY: Record<keyof OpenRequestCriteria, string> = {
  city: 'ville',
  neighborhood: 'quartier',
  unitType: 'logement',
  frequency: 'type',
  bedrooms: 'chambres',
  furnished: 'meuble',
  rent: 'loyer'
}

export function hasOpenRequestFilter(c: OpenRequestCriteria): boolean {
  return Object.values(c).some(Boolean)
}

function positiveInt(v: string): number | undefined {
  const n = Number(v.replace(/\D/g, ''))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/**
 * Filtres de `GET /housing-requests/open` (#35). Le loyer du propriétaire sert de
 * borne des deux côtés : ne restent que les demandes dont la fourchette de budget
 * le contient, ou qui n'en précisent pas.
 */
export function openRequestFilters(c: OpenRequestCriteria): OpenHousingRequestsFilters {
  const rent = positiveInt(c.rent)
  return {
    city_id: c.city || undefined,
    neighborhood_id: c.neighborhood || undefined,
    unit_type_reference_id: c.unitType || undefined,
    desired_billing_frequency: c.frequency || undefined,
    min_bedrooms: positiveInt(c.bedrooms),
    desired_furnished_level: c.furnished || undefined,
    min_budget: rent,
    max_budget: rent
  }
}

/** Ce que les filtres actifs écartent : les critères stricts écartent les demandes qui ne les précisent pas, les autres non. */
export function openRequestFilterHint(c: OpenRequestCriteria): string | null {
  const strict = [
    c.city || c.neighborhood ? (c.neighborhood ? 'le quartier' : 'la ville') : '',
    c.unitType ? 'le type de logement' : '',
    c.frequency ? 'le choix entre séjour et location' : ''
  ].filter(Boolean)
  const loose = [c.bedrooms ? 'les chambres' : '', c.furnished ? "l'ameublement" : '', c.rent ? 'le budget' : ''].filter(Boolean)
  const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ou ${items.at(-1)}` : items[0])
  const parts: string[] = []
  if (strict.length) parts.push(`Les demandes qui ne précisent pas ${list(strict)} n'apparaissent pas avec ce filtre.`)
  if (loose.length) parts.push(`Une demande qui ne précise pas ${list(loose)} reste affichée.`)
  return parts.length ? parts.join(' ') : null
}
