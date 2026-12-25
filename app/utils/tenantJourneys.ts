import type { BookingSummary, HousingRequestSummary, LeaseSummary, RentalRequestSummary, VisitSummary, WaitlistEntry } from '../types/tenant'
import { waitlistFreed } from './waitlist'
import { bookingPhase } from './bookings'
import { leasePhase } from './leases'
import { requestBudgetLabel, requestTitle } from './housingRequest'
import { visitDate, visitExpired } from './visits'
import { bookingPayLink, leaseEntryLink, leaseSignLink } from './tenantLinks'
import { frDate, frDayTime, frTime } from '~/utils/dates'

/**
 * « Mes démarches » (audit « utilisateur le moins instruit », #8) : au lieu de quatre rubriques
 * (visites, candidatures, séjours, demandes) qui sont quatre morceaux d'une même démarche, une ligne
 * par logement avec où elle en est et, s'il y en a une, l'action à faire. Les étapes et l'historique
 * sont sur la page de détail.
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
/** `warn` : à faire ; `ok` : bonne nouvelle ; `neutral` : on attend, ou c'est fini. */
export type JourneyTone = 'ok' | 'warn' | 'neutral'

export interface Journey {
  key: string
  kind: JourneyKind
  title: string
  subtitle: string | null
  /** Où elle en est, en quelques mots, et la précision qui va dessous. */
  status: string
  detail?: string
  tone: JourneyTone
  urgency: JourneyUrgency
  /** Bouton principal (signer, payer, candidater…), absent quand il n'y a rien à faire. */
  action: { label: string; to: string } | null
  /** Page de détail : la visite, la candidature, le bail ou le séjour concerné. */
  to: string
  /** Date du dernier mouvement connu, pour trier. */
  sortDate: string
}

function dayLabel(iso: string): string {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long' })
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
  const base = { key: `location-${unitId}`, kind: 'location' as const, title, subtitle: place, sortDate: cur.created }

  if (cur.stage === 0) {
    const v = cur.visit
    const when = visitDate(v)
    const to = `/locataire/visites/${v.id}`
    if (visitExpired(v, now)) return { ...base, status: 'Visite sans réponse', detail: frDayTime(when, true), tone: 'neutral', urgency: 'closed', action: null, to }
    const upcoming = new Date(when).getTime() > now.getTime()
    switch (v.status) {
      case 'pending':
        return { ...base, status: 'Visite demandée', detail: `${frDayTime(when, true)} · réponse attendue`, tone: 'neutral', urgency: 'waiting', action: null, to }
      case 'confirmed':
      case 'completed': {
        if (v.status === 'confirmed' && upcoming) return { ...base, status: 'Visite confirmée', detail: frDayTime(when, true), tone: 'ok', urgency: 'upcoming', action: null, to }
        /* Visite faite (ou confirmée et passée) : la suite, c'est la candidature, depuis l'annonce. */
        const listing = listingLink(propertyId, unitId)
        return {
          ...base,
          status: 'Visite faite',
          detail: 'Le logement vous plaît ? Envoyez votre candidature.',
          tone: listing ? 'warn' : 'neutral',
          urgency: listing ? 'action' : 'waiting',
          action: listing ? { label: 'Candidater', to: `${listing}&candidature=1` } : null,
          to
        }
      }
      case 'rejected':
        return { ...base, status: 'Visite refusée', tone: 'neutral', urgency: 'closed', action: null, to }
      default:
        return { ...base, status: 'Visite annulée', tone: 'neutral', urgency: 'closed', action: null, to }
    }
  }

  if (cur.stage === 1) {
    const r = cur.request
    const to = `/locataire/candidatures/${r.id}`
    switch (r.status) {
      case 'pending':
        return { ...base, status: 'Candidature envoyée', detail: 'Réponse du propriétaire attendue', tone: 'neutral', urgency: 'waiting', action: null, to }
      case 'accepted':
        return { ...base, status: 'Candidature retenue', detail: 'Le propriétaire prépare votre bail', tone: 'ok', urgency: 'waiting', action: null, to }
      case 'rejected':
        return { ...base, status: 'Candidature non retenue', tone: 'neutral', urgency: 'closed', action: null, to }
      default:
        return { ...base, status: 'Candidature retirée', tone: 'neutral', urgency: 'closed', action: null, to }
    }
  }

  const l = cur.lease
  const to = `/locataire/bail?lease=${l.id}`
  switch (leasePhase(l)) {
    case 'draft':
      return { ...base, status: 'Bail en préparation', detail: 'Le propriétaire doit vous l’envoyer', tone: 'neutral', urgency: 'waiting', action: null, to }
    case 'awaiting_tenant':
      return { ...base, status: 'Bail à signer', detail: 'Relisez-le, puis signez-le', tone: 'warn', urgency: 'action', action: { label: 'Signer le bail', to: leaseSignLink(l.id) }, to }
    case 'awaiting_entry':
      return { ...base, status: 'Caution et avance à payer', detail: 'Dernière étape avant d’emménager', tone: 'warn', urgency: 'action', action: { label: 'Payer', to: leaseEntryLink(l.id) }, to }
    case 'active':
    case 'notice':
    case 'inconsistent':
      return { ...base, status: 'Bail actif', tone: 'ok', urgency: 'done', action: null, to }
    case 'withdrawn':
      return { ...base, status: 'Bail annulé', detail: 'Avant votre signature', tone: 'neutral', urgency: 'closed', action: null, to }
    case 'cancelled_unpaid':
      return { ...base, status: 'Bail annulé', detail: 'Caution et avance non payées', tone: 'neutral', urgency: 'closed', action: null, to }
    default:
      return { ...base, status: 'Bail terminé', tone: 'neutral', urgency: 'done', action: null, to }
  }
}

/* ------------------------------------------------------------------ */
/* Séjours et demandes                                                 */
/* ------------------------------------------------------------------ */

function nightsLabel(n: number): string {
  return `${n} nuit${n > 1 ? 's' : ''}`
}

function sejourJourney(b: BookingSummary, now: Date): Journey {
  const to = `/locataire/reservations/${b.id}`
  const base = {
    key: `sejour-${b.id}`,
    kind: 'sejour' as const,
    title: b.unit?.name ?? 'Logement retiré de la plateforme',
    subtitle: `${b.extended_from_booking_id ? 'Prolongation · ' : ''}Du ${dayLabel(b.check_in)} au ${dayLabel(b.check_out)} · ${nightsLabel(b.nights)}`,
    sortDate: b.check_in
  }
  switch (bookingPhase(b, now)) {
    case 'hold':
      return { ...base, status: 'Séjour à payer', detail: b.expires_at ? `Avant ${frTime(b.expires_at)}, sinon les dates sont libérées` : 'Sinon les dates sont libérées', tone: 'warn', urgency: 'action', action: { label: 'Payer', to: bookingPayLink(b.id) }, to }
    case 'hold_expired':
      return { ...base, status: 'Délai dépassé', detail: 'Dates libérées, rien n’a été payé', tone: 'neutral', urgency: 'closed', action: null, to }
    case 'upcoming':
      return { ...base, status: 'Séjour payé', detail: `Arrivée le ${dayLabel(b.check_in)}`, tone: 'ok', urgency: 'upcoming', action: null, to }
    case 'ongoing':
      return { ...base, status: 'Séjour en cours', detail: `Départ le ${dayLabel(b.check_out)}`, tone: 'ok', urgency: 'upcoming', action: null, to }
    case 'past':
      return { ...base, status: 'Séjour terminé', tone: 'neutral', urgency: 'done', action: null, to }
    default:
      return { ...base, status: 'Séjour annulé', tone: 'neutral', urgency: 'closed', action: null, to }
  }
}

function demandeJourney(r: HousingRequestSummary): Journey {
  const to = `/locataire/demandes/${r.id}`
  const subtitle = [r.neighborhood?.name ? r.city?.name : null, requestBudgetLabel(r)].filter(Boolean).join(' · ') || null
  const base = { key: `demande-${r.id}`, kind: 'demande' as const, title: requestTitle(r, 'Votre demande'), subtitle, sortDate: r.created_at }
  if (r.status === 'closed') return { ...base, status: 'Demande fermée', tone: 'neutral', urgency: 'closed', action: null, to }
  if (r.response_count > 0) {
    const n = r.response_count
    return { ...base, status: `${n} proposition${n > 1 ? 's' : ''}`, detail: 'Regardez si un logement vous plaît', tone: 'warn', urgency: 'action', action: { label: n > 1 ? 'Voir les propositions' : 'Voir la proposition', to }, to }
  }
  return { ...base, status: 'Demande publiée', detail: 'En attente de propositions', tone: 'neutral', urgency: 'waiting', action: null, to }
}

/**
 * Liste d'attente : une ligne par logement suivi. Prévenu (`notified_at`) : le logement s'est libéré,
 * c'est à faire tout de suite, sauf s'il a été repris depuis ; sinon, on attend qu'il se libère.
 */
function attenteJourney(w: WaitlistEntry): Journey {
  // `GET /units/waitlist/mine` joint l'unité complète, `property_id` compris (colonne de l'entité) — absent du type.
  const listing = listingLink((w.unit as { property_id?: string | null }).property_id, w.unit_id)
  const to = listing ?? '/recherche'
  const base = { key: `attente-${w.id}`, kind: 'attente' as const, title: w.unit?.name ?? 'Logement retiré de la plateforme', subtitle: `Inscrit le ${dayLabel(w.created_at)}`, to }
  if (w.notified_at && !waitlistFreed(w)) {
    return { ...base, status: 'Repris entre-temps', detail: 'Réinscrivez-vous depuis l’annonce pour être prévenu', tone: 'neutral', urgency: 'waiting', action: null, sortDate: w.notified_at }
  }
  if (w.notified_at) {
    return { ...base, status: 'De nouveau libre', detail: 'La place peut repartir vite', tone: 'warn', urgency: 'action', action: listing ? { label: "Voir l'annonce", to: listing } : null, sortDate: w.notified_at }
  }
  return { ...base, status: 'Liste d’attente', detail: 'Nous vous préviendrons dès qu’il se libère', tone: 'neutral', urgency: 'waiting', action: null, sortDate: w.created_at }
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
