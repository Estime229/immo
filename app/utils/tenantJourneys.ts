import type { BookingSummary, HousingRequestSummary, LeaseSummary, RentalRequestSummary, VisitSummary, WaitlistEntry } from '../types/tenant'
import { bookingPhase } from './bookings'
import { leasePhase } from './leases'
import { REQUEST_FREQUENCY_LABEL, requestBudgetLabel } from './housingRequest'
import { visitDate, visitExpired } from './visits'
import { bookingPayLink, leaseEntryLink, leaseSignLink } from './tenantLinks'
import { frDate } from '~/utils/dates'

/**
 * « Mes démarches » (audit « utilisateur le moins instruit », #8) : au lieu de quatre rubriques
 * (visites, candidatures, séjours, demandes) qui sont quatre morceaux d'une même démarche, une ligne
 * par logement avec son étape et, s'il y en a une, l'action à faire.
 *
 * Une location suit Visite → Candidature → Bail signé → Caution et avance ; un séjour suit
 * Réservé → Payé → Séjour ; une demande de logement n'a pas de logement, elle a sa propre ligne.
 * Logique pure, testée dans tests/tenantJourneys.test.ts.
 */
export type JourneyKind = 'location' | 'sejour' | 'demande' | 'attente'

/**
 * - `action` : le locataire doit faire quelque chose (signer, payer, candidater) ;
 * - `waiting` : la balle est dans le camp du propriétaire ;
 * - `upcoming` : rien à faire, une date approche (visite confirmée, séjour payé) ;
 * - `done` : la démarche a abouti (bail actif, séjour terminé) ;
 * - `closed` : elle s'est arrêtée (refus, annulation, délai dépassé).
 */
export type JourneyUrgency = 'action' | 'waiting' | 'upcoming' | 'done' | 'closed'
export type StepState = 'done' | 'current' | 'todo' | 'skipped'
export type JourneyTone = 'ok' | 'warn' | 'info' | 'neutral'

export interface JourneyStep { label: string; state: StepState }

export interface Journey {
  key: string
  kind: JourneyKind
  title: string
  subtitle: string | null
  status: string
  tone: JourneyTone
  urgency: JourneyUrgency
  steps: JourneyStep[]
  /** Bouton principal (signer, payer, candidater…), absent quand il n'y a rien à faire. */
  action: { label: string; to: string } | null
  /** Page de détail : la visite, la candidature, le bail ou le séjour concerné. */
  to: string
  /** Date du dernier mouvement connu, pour trier. */
  sortDate: string
}

export const LOCATION_STEPS = ['Visite', 'Candidature', 'Bail signé', 'Caution et avance'] as const
export const SEJOUR_STEPS = ['Réservé', 'Payé', 'Séjour'] as const

/** Étapes d'une frise : celles avant `current` sont faites (ou sautées), celle-ci en cours, la suite à faire. */
function stepsOf(labels: readonly string[], current: number, opts: { skipped?: number[]; allDone?: boolean } = {}): JourneyStep[] {
  return labels.map((label, i) => {
    if (opts.allDone) return { label, state: opts.skipped?.includes(i) ? 'skipped' : 'done' }
    if (i < current) return { label, state: opts.skipped?.includes(i) ? 'skipped' : 'done' }
    return { label, state: i === current ? 'current' : 'todo' }
  })
}

function dayLabel(iso: string): string {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long' })
}
/** « 10 h », « 10 h 30 » : l'heure comme on la dit. */
function timeLabel(iso: string): string {
  const d = new Date(iso)
  const m = d.getMinutes()
  return `${d.getHours()} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`
}
function dayTimeLabel(iso: string): string {
  return `${frDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })} à ${timeLabel(iso)}`
}

/* ------------------------------------------------------------------ */
/* Locations : un logement, ses visites, candidatures et baux          */
/* ------------------------------------------------------------------ */

type Artifact =
  | { stage: 0; created: string; ended: boolean; visit: VisitSummary }
  | { stage: 1; created: string; ended: boolean; request: RentalRequestSummary }
  | { stage: 2; created: string; ended: boolean; lease: LeaseSummary }

function visitEnded(v: VisitSummary, now: Date): boolean {
  return v.status === 'rejected' || v.status === 'cancelled' || visitExpired(v, now)
}
function leaseEnded(l: LeaseSummary): boolean {
  const p = leasePhase(l)
  return p === 'terminated' || p === 'cancelled_unpaid' || p === 'withdrawn'
}

/**
 * Pièce qui dit où en est le logement. On ne regarde que ce qui a été créé après la dernière pièce
 * close (refus, annulation) : une visite faite puis une candidature refusée donnent « refusée », une
 * candidature refusée puis une nouvelle visite donnent la visite. Parmi le reste, l'étape la plus
 * avancée l'emporte ; s'il ne reste rien, c'est la dernière pièce close (démarche terminée).
 */
export function currentArtifact(items: Artifact[]): Artifact | null {
  if (!items.length) return null
  const byDate = [...items].sort((a, b) => a.created.localeCompare(b.created))
  const lastEnded = [...byDate].reverse().find(a => a.ended)
  const live = byDate.filter(a => !a.ended && (!lastEnded || a.created > lastEnded.created))
  if (!live.length) return lastEnded ?? null
  return live.sort((a, b) => b.stage - a.stage || b.created.localeCompare(a.created))[0]!
}

function unitTitle(unit: { name?: string | null; property?: { name?: string | null } | null } | null, propertyName?: string | null): string {
  const parts = [unit?.name, unit?.property?.name ?? propertyName].filter(Boolean)
  return parts.length ? parts.join(' — ') : 'Logement retiré de la plateforme'
}

function listingLink(propertyId: string | null | undefined, unitId: string): string | null {
  return propertyId ? `/biens/${propertyId}?unit=${unitId}` : null
}

function locationJourney(unitId: string, items: Artifact[], now: Date): Journey | null {
  const cur = currentArtifact(items)
  if (!cur) return null
  const visit = items.filter((a): a is Extract<Artifact, { stage: 0 }> => a.stage === 0).map(a => a.visit).sort((a, b) => (b.created_at ?? b.requested_at).localeCompare(a.created_at ?? a.requested_at))[0]
  const request = items.filter((a): a is Extract<Artifact, { stage: 1 }> => a.stage === 1).map(a => a.request).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  const unit = request?.unit ?? visit?.unit ?? null
  const leaseOnly = cur.stage === 2 ? cur.lease : null
  const title = leaseOnly && !unit ? unitTitle(leaseOnly.unit, leaseOnly.property?.name) : unitTitle(unit)
  const propertyId = unit?.property_id ?? leaseOnly?.property?.id ?? null
  const place = request?.unit?.property?.address ?? visit?.unit?.property?.address ?? request?.unit?.city?.name ?? null
  /* Étape sautée : on peut candidater sans avoir visité, et un propriétaire peut créer le bail sans candidature. */
  const visited = items.some(a => a.stage === 0 && (a.visit.status === 'completed' || (a.visit.status === 'confirmed' && new Date(visitDate(a.visit)).getTime() <= now.getTime())))
  const applied = items.some(a => a.stage === 1 && a.request.status === 'accepted')
  const skipped = visited ? [] : [0]
  const base = { key: `location-${unitId}`, kind: 'location' as const, title, subtitle: place, sortDate: cur.created }

  if (cur.stage === 0) {
    const v = cur.visit
    const when = visitDate(v)
    const to = `/locataire/visites?visit=${v.id}`
    const steps = stepsOf(LOCATION_STEPS, 0)
    if (visitExpired(v, now)) return { ...base, status: 'Visite restée sans réponse du propriétaire.', tone: 'neutral', urgency: 'closed', steps, action: null, to }
    const upcoming = new Date(when).getTime() > now.getTime()
    switch (v.status) {
      case 'pending':
        return { ...base, status: `Visite demandée pour le ${dayTimeLabel(when)} : le propriétaire doit répondre.`, tone: 'warn', urgency: 'waiting', steps, action: null, to }
      case 'confirmed':
      case 'completed': {
        if (v.status === 'confirmed' && upcoming) return { ...base, status: `Visite confirmée : ${dayTimeLabel(when)}.`, tone: 'ok', urgency: 'upcoming', steps, action: null, to }
        /* Visite faite (ou confirmée et passée) : la suite, c'est la candidature, depuis l'annonce. */
        const listing = listingLink(propertyId, unitId)
        return {
          ...base,
          status: 'Visite faite. Si le logement vous plaît, envoyez votre candidature.',
          tone: 'info',
          urgency: listing ? 'action' : 'waiting',
          steps: stepsOf(LOCATION_STEPS, 1),
          action: listing ? { label: 'Candidater', to: `${listing}&candidature=1` } : null,
          to
        }
      }
      case 'rejected':
        return { ...base, status: 'Visite refusée par le propriétaire.', tone: 'neutral', urgency: 'closed', steps, action: null, to }
      default:
        return { ...base, status: 'Visite annulée.', tone: 'neutral', urgency: 'closed', steps, action: null, to }
    }
  }

  if (cur.stage === 1) {
    const r = cur.request
    const to = `/locataire/candidatures?request=${r.id}`
    switch (r.status) {
      case 'pending':
        return { ...base, status: 'Candidature envoyée : le propriétaire doit répondre.', tone: 'warn', urgency: 'waiting', steps: stepsOf(LOCATION_STEPS, 1, { skipped }), action: null, to }
      case 'accepted':
        return { ...base, status: 'Vous êtes retenu ! Le propriétaire prépare votre bail.', tone: 'ok', urgency: 'waiting', steps: stepsOf(LOCATION_STEPS, 2, { skipped }), action: null, to }
      case 'rejected':
        return { ...base, status: 'Candidature non retenue.', tone: 'neutral', urgency: 'closed', steps: stepsOf(LOCATION_STEPS, 1, { skipped }), action: null, to }
      default:
        return { ...base, status: 'Candidature retirée.', tone: 'neutral', urgency: 'closed', steps: stepsOf(LOCATION_STEPS, 1, { skipped }), action: null, to }
    }
  }

  const l = cur.lease
  const to = `/locataire/bail?lease=${l.id}`
  const leaseSkipped = [...(visited ? [] : [0]), ...(applied ? [] : [1])]
  switch (leasePhase(l)) {
    case 'draft':
      return { ...base, status: 'Le propriétaire prépare votre bail.', tone: 'ok', urgency: 'waiting', steps: stepsOf(LOCATION_STEPS, 2, { skipped: leaseSkipped }), action: null, to }
    case 'awaiting_tenant':
      return { ...base, status: 'Votre bail est prêt : relisez-le, puis signez-le.', tone: 'warn', urgency: 'action', steps: stepsOf(LOCATION_STEPS, 2, { skipped: leaseSkipped }), action: { label: 'Signer le bail', to: leaseSignLink(l.id) }, to }
    case 'awaiting_entry':
      return { ...base, status: 'Dernière étape : payer la caution et l’avance.', tone: 'warn', urgency: 'action', steps: stepsOf(LOCATION_STEPS, 3, { skipped: leaseSkipped }), action: { label: 'Payer', to: leaseEntryLink(l.id) }, to }
    case 'active':
    case 'notice':
    case 'inconsistent':
      return { ...base, status: 'Bail actif : vous louez ce logement.', tone: 'ok', urgency: 'done', steps: stepsOf(LOCATION_STEPS, 4, { skipped: leaseSkipped, allDone: true }), action: null, to }
    case 'withdrawn':
      return { ...base, status: 'Bail annulé avant signature.', tone: 'neutral', urgency: 'closed', steps: stepsOf(LOCATION_STEPS, 2, { skipped: leaseSkipped }), action: null, to }
    case 'cancelled_unpaid':
      return { ...base, status: 'Bail annulé : la caution et l’avance n’ont pas été payées.', tone: 'neutral', urgency: 'closed', steps: stepsOf(LOCATION_STEPS, 3, { skipped: leaseSkipped }), action: null, to }
    default:
      return { ...base, status: 'Bail terminé.', tone: 'neutral', urgency: 'done', steps: stepsOf(LOCATION_STEPS, 4, { skipped: leaseSkipped, allDone: true }), action: null, to }
  }
}

/* ------------------------------------------------------------------ */
/* Séjours et demandes                                                 */
/* ------------------------------------------------------------------ */

function nightsLabel(n: number): string {
  return `${n} nuit${n > 1 ? 's' : ''}`
}

function sejourJourney(b: BookingSummary, now: Date): Journey {
  const to = `/locataire/reservations?booking=${b.id}`
  const base = {
    key: `sejour-${b.id}`,
    kind: 'sejour' as const,
    title: b.unit?.name ?? 'Logement retiré de la plateforme',
    subtitle: `${b.extended_from_booking_id ? 'Prolongation · ' : ''}Du ${dayLabel(b.check_in)} au ${dayLabel(b.check_out)} · ${nightsLabel(b.nights)}`,
    sortDate: b.check_in
  }
  switch (bookingPhase(b, now)) {
    case 'hold':
      return { ...base, status: b.expires_at ? `À payer avant ${timeLabel(b.expires_at)}, sinon les dates sont libérées.` : 'À payer, sinon les dates sont libérées.', tone: 'warn', urgency: 'action', steps: stepsOf(SEJOUR_STEPS, 1), action: { label: 'Payer', to: bookingPayLink(b.id) }, to }
    case 'hold_expired':
      return { ...base, status: 'Délai de paiement dépassé : les dates ont été libérées, rien n’a été payé.', tone: 'neutral', urgency: 'closed', steps: stepsOf(SEJOUR_STEPS, 1), action: null, to }
    case 'upcoming':
      return { ...base, status: `Séjour payé : arrivée le ${dayLabel(b.check_in)}.`, tone: 'ok', urgency: 'upcoming', steps: stepsOf(SEJOUR_STEPS, 2), action: null, to }
    case 'ongoing':
      return { ...base, status: `Séjour en cours : départ le ${dayLabel(b.check_out)}.`, tone: 'ok', urgency: 'upcoming', steps: stepsOf(SEJOUR_STEPS, 2), action: null, to }
    case 'past':
      return { ...base, status: 'Séjour terminé.', tone: 'neutral', urgency: 'done', steps: stepsOf(SEJOUR_STEPS, 3, { allDone: true }), action: null, to }
    default:
      return { ...base, status: 'Séjour annulé.', tone: 'neutral', urgency: 'closed', steps: stepsOf(SEJOUR_STEPS, 1), action: null, to }
  }
}

/** « Location à Fidjrossè », « Séjour à Cotonou », « Logement à Cotonou » ; sans lieu, « Votre demande ». */
function demandeTitle(r: HousingRequestSummary): string {
  const what = (r.desired_billing_frequency && REQUEST_FREQUENCY_LABEL[r.desired_billing_frequency]) || 'Logement'
  const where = r.neighborhood?.name ?? r.city?.name
  return where ? `${what} à ${where}` : 'Votre demande'
}

function demandeJourney(r: HousingRequestSummary): Journey {
  const to = `/locataire/demandes?request=${r.id}`
  const subtitle = [r.neighborhood?.name ? r.city?.name : null, requestBudgetLabel(r)].filter(Boolean).join(' · ') || null
  const base = { key: `demande-${r.id}`, kind: 'demande' as const, title: demandeTitle(r), subtitle, steps: [], sortDate: r.created_at }
  if (r.status === 'closed') return { ...base, status: 'Demande fermée.', tone: 'neutral', urgency: 'closed', action: null, to }
  if (r.response_count > 0) {
    const n = r.response_count
    return { ...base, status: `${n} proposition${n > 1 ? 's' : ''} de propriétaire${n > 1 ? 's' : ''} : regardez si un logement vous plaît.`, tone: 'info', urgency: 'action', action: { label: n > 1 ? 'Voir les propositions' : 'Voir la proposition', to }, to }
  }
  return { ...base, status: 'Publiée : les propriétaires peuvent vous proposer un logement.', tone: 'neutral', urgency: 'waiting', action: null, to }
}

/**
 * Liste d'attente : une ligne par logement suivi. Prévenu (`notified_at`) : le logement s'est libéré,
 * c'est à faire tout de suite ; sinon, on attend qu'il se libère.
 */
function attenteJourney(w: WaitlistEntry): Journey {
  // `GET /units/waitlist/mine` joint l'unité complète, `property_id` compris (colonne de l'entité) — absent du type.
  const listing = listingLink((w.unit as { property_id?: string | null }).property_id, w.unit_id)
  const to = listing ?? '/recherche'
  const base = { key: `attente-${w.id}`, kind: 'attente' as const, title: w.unit?.name ?? 'Logement retiré de la plateforme', subtitle: `Inscrit le ${dayLabel(w.created_at)}`, steps: [], to }
  if (w.notified_at) {
    return { ...base, status: 'Ce logement est de nouveau libre : réagissez vite, la place peut repartir.', tone: 'info', urgency: 'action', action: listing ? { label: "Voir l'annonce", to: listing } : null, sortDate: w.notified_at }
  }
  return { ...base, status: 'Vous serez prévenu dès que ce logement se libère.', tone: 'neutral', urgency: 'waiting', action: null, sortDate: w.created_at }
}

/* ------------------------------------------------------------------ */
/* Assemblage                                                          */
/* ------------------------------------------------------------------ */

export interface JourneySources {
  visits?: VisitSummary[]
  requests?: RentalRequestSummary[]
  leases?: LeaseSummary[]
  bookings?: BookingSummary[]
  housingRequests?: HousingRequestSummary[]
  waitlist?: WaitlistEntry[]
}

const URGENCY_ORDER: Record<JourneyUrgency, number> = { action: 0, waiting: 1, upcoming: 2, done: 3, closed: 4 }

/**
 * Toutes les démarches, triées : à faire d'abord, puis en attente du propriétaire, puis à venir,
 * puis abouties et arrêtées. À urgence égale, le mouvement le plus récent d'abord — sauf « à venir »,
 * où la date la plus proche passe devant.
 */
export function buildJourneys(src: JourneySources, now: Date = new Date()): Journey[] {
  const byUnit = new Map<string, Artifact[]>()
  const push = (unitId: string | null | undefined, a: Artifact) => {
    if (!unitId) return
    byUnit.set(unitId, [...(byUnit.get(unitId) ?? []), a])
  }
  for (const v of src.visits ?? []) push(v.unit_id, { stage: 0, created: v.created_at ?? v.requested_at, ended: visitEnded(v, now), visit: v })
  for (const r of src.requests ?? []) push(r.unit_id, { stage: 1, created: r.created_at, ended: r.status === 'rejected' || r.status === 'withdrawn', request: r })
  for (const l of src.leases ?? []) push(l.unit?.id, { stage: 2, created: l.created_at ?? l.start_date, ended: leaseEnded(l), lease: l })

  const journeys: Journey[] = []
  for (const [unitId, items] of byUnit) {
    const j = locationJourney(unitId, items, now)
    if (j) journeys.push(j)
  }
  for (const b of src.bookings ?? []) journeys.push(sejourJourney(b, now))
  for (const r of src.housingRequests ?? []) journeys.push(demandeJourney(r))
  // Un logement déjà suivi par une visite, une candidature ou un bail n'a pas de ligne « liste d'attente » en plus.
  for (const w of src.waitlist ?? []) if (!byUnit.has(w.unit_id)) journeys.push(attenteJourney(w))

  return journeys.sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency]
    || (a.urgency === 'upcoming' ? a.sortDate.localeCompare(b.sortDate) : b.sortDate.localeCompare(a.sortDate)))
}

/** Les trois blocs de la page : à faire, en cours (attente et à venir), terminées. */
export function splitJourneys(list: Journey[]): { todo: Journey[]; ongoing: Journey[]; finished: Journey[] } {
  return {
    todo: list.filter(j => j.urgency === 'action'),
    ongoing: list.filter(j => j.urgency === 'waiting' || j.urgency === 'upcoming'),
    finished: list.filter(j => j.urgency === 'done' || j.urgency === 'closed')
  }
}
