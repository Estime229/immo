import type { ArtisanRequestSummary } from '../types/artisan'
import type { LandlordAlert } from '../types/landlord'
import type { RentalRequestSummary, SignalSummary, VisitSummary } from '../types/tenant'
import { interventionPhase, missionTitle } from './artisanRequests'
import { verificationLink, type VerificationStage } from './kycStatus'
import { alertSeverity, alertTarget } from './proAlerts'
import { visitBucket, visitDate } from './visits'
import { frDate } from '~/utils/dates'

/**
 * « À faire » : le premier bloc des trois accueils (locataire, propriétaire, artisan), affiché par
 * `<HomeTodoList>`. Chaque ligne mène droit à l'action ; la plus urgente est en tête.
 * Celles du locataire sont dans utils/tenantDashboard.ts (`buildHomeTodos`).
 */
export interface HomeTodo {
  key: string
  label: string
  hint?: string
  cta: string
  to: string
  /** Retard ou refus : seul cas où la ligne passe en rouge. */
  late?: boolean
}

const VERIFICATION_HINT = {
  locataire: 'Demandée pour signer un bail.',
  pro: 'Vos annonces seront visibles une fois votre identité validée.',
  artisan: 'Demandée pour retirer votre argent.'
} as const

/**
 * La vérification d'identité, sur une ligne. `null` une fois vérifié, et pendant l'examen :
 * il n'y a alors rien à faire (l'accueil le dit en une phrase).
 */
export function verificationTodo(stage: VerificationStage, space: keyof typeof VERIFICATION_HINT): HomeTodo | null {
  const to = verificationLink(`/${space}`)
  if (stage === 'todo') return { key: 'kyc', label: 'Vérifier mon identité', hint: VERIFICATION_HINT[space], cta: 'Vérifier', to }
  if (stage === 'rejected') return { key: 'kyc', label: 'Pièce d\'identité refusée', hint: 'Envoyez une nouvelle photo, nette et entière.', cta: 'Reprendre', to, late: true }
  return null
}

function money(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} F`
}

/** « Mariam S. » ; `null` si le nom manque. */
export function shortName(p: { first_name?: string | null; last_name?: string | null } | null | undefined): string | null {
  const first = p?.first_name?.trim()
  const last = p?.last_name?.trim()
  if (!first) return last || null
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first
}

function join(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' · ')
}

/** Alerte de l'API. Loyer en retard : le montant et la date viennent des métadonnées, plus lisibles que « Impayé depuis +5j ». */
function alertTodo(a: LandlordAlert, i: number): HomeTodo {
  const target = alertTarget(a)
  const late = alertSeverity(a.severity) === 'danger'
  const { amount, due_date: due } = a.metadata ?? {}
  if (a.type === 'overdue' && typeof amount === 'number') {
    const title = /:\s*(.+?)\s*\([^()]*\)\s*$/.exec(a.message)?.[1]
    const day = typeof due === 'string' ? new Date(due) : null
    const since = day && !Number.isNaN(day.getTime()) ? `dû le ${frDate(day, { day: 'numeric', month: 'long' })}` : null
    return { key: `alert-${i}`, label: 'Loyer en retard', hint: join(title, money(amount), since), cta: 'Voir', to: target.to, late }
  }
  return { key: `alert-${i}`, label: a.message, cta: 'Voir', to: target.to, late }
}

/**
 * Ce qui attend le propriétaire : retards, candidatures, visites, signalements, puis le reste des
 * alertes. L'API n'alerte que sur trois cas (retard de plus de 5 jours, bail qui finit, visite sans
 * réponse depuis 48 h) : les listes complètent, et remplacent les alertes sur le même sujet.
 * `deposits` : cautions à vérifier (`ownerDepositTodos`), juste après les retards, car leur délai court.
 */
export function buildOwnerTodos(src: { alerts: LandlordAlert[]; requests: RentalRequestSummary[]; visits: VisitSummary[]; signals: SignalSummary[]; deposits?: HomeTodo[] }, now: Date = new Date()): HomeTodo[] {
  const alerts = src.alerts
    .filter(a => !/visit|rental_request|candida/.test(a.type))
    .map(alertTodo)
  const requests = src.requests
    .filter(r => r.status === 'pending')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(r => ({ key: `request-${r.id}`, label: 'Répondre à une candidature', hint: join(shortName(r.tenant), r.unit?.name), cta: 'Répondre', to: `/pro/candidatures/${r.id}` }))
  const visits = src.visits
    .filter(v => visitBucket(v, now) === 'todo')
    .sort((a, b) => visitDate(a).localeCompare(visitDate(b)))
    .map(v => ({
      key: `visit-${v.id}`,
      label: 'Confirmer une visite',
      hint: join(frDate(visitDate(v), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), v.unit?.name),
      cta: 'Répondre',
      to: `/pro/visites/${v.id}`
    }))
  const signals = src.signals
    .filter(s => s.status === 'open')
    .sort((a, b) => Number(b.priority === 'urgent') - Number(a.priority === 'urgent') || a.created_at.localeCompare(b.created_at))
    .map(s => ({ key: `signal-${s.id}`, urgent: s.priority === 'urgent', label: s.priority === 'urgent' ? `Urgent : ${s.title}` : s.title, hint: join('Signalement', s.unit?.name), cta: 'Traiter', to: `/pro/signalements/${s.id}` }))
  const strip = ({ urgent: _urgent, ...t }: typeof signals[number]): HomeTodo => t
  return [
    ...alerts.filter(a => a.late),
    ...(src.deposits ?? []),
    ...signals.filter(s => s.urgent).map(strip),
    ...requests,
    ...visits,
    ...signals.filter(s => !s.urgent).map(strip),
    ...alerts.filter(a => !a.late)
  ]
}

/** Ce qui attend l'artisan : à réaliser, litiges, puis négociations. Une offre acceptée mais pas payée n'y est pas : il n'a qu'à attendre. */
export function buildArtisanTodos(requests: ArtisanRequestSummary[]): HomeTodo[] {
  const of = (phase: ReturnType<typeof interventionPhase>) => requests
    .filter(r => interventionPhase(r) === phase)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const base = (r: ArtisanRequestSummary) => ({
    key: `mission-${r.id}`,
    label: missionTitle(r.description, 'Intervention').text,
    to: `/artisan/missions?tab=encours&request=${r.id}`
  })
  const place = (r: ArtisanRequestSummary) => join(r.unit?.name, r.unit?.address)
  return [
    ...of('in_progress').map(r => ({ ...base(r), hint: join('Payée, à réaliser', place(r)), cta: 'Ouvrir' })),
    ...of('disputed').map(r => ({ ...base(r), hint: join('Litige à régler', r.unit?.name), cta: 'Régler', late: true })),
    ...of('open').map(r => ({ ...base(r), hint: join('En négociation', r.unit?.name), cta: 'Voir' }))
  ]
}
