import { invoiceView, leasePhase, sortInvoices } from './leases'
import { bookingPhase } from './bookings'
import type { BookingSummary, HousingRequestSummary, LeaseInvoice, LeaseSummary, WaitlistEntry } from '../types/tenant'
import { waitlistFreed } from './waitlist'
import type { Journey } from './tenantJourneys'
import { bookingPayLink, leaseEntryLink, leaseSignLink } from './tenantLinks'
import { frDate } from '~/utils/dates'

/** Une échéance et son bail : de quoi ouvrir le paiement (`/locataire/bail?lease=…&pay=…`). */
export interface LeaseInvoiceInfo {
  lease: LeaseSummary
  invoice: LeaseInvoice
}

/** Fenêtre du rappel « Prochain loyer » : assez tôt pour recharger le wallet à temps. */
export const UPCOMING_RENT_DAYS = 7

/** Jour local AAAA-MM-JJ — même convention que `invoiceView` (leases.ts), qui compare des jours et non des instants. */
function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Échue = la date d'échéance est passée d'au moins un jour. Avant, la bannière
 * comparait l'instant à minuit UTC du jour d'échéance : le jour même, elle
 * criait « était dû » alors que l'échéancier affichait encore « À payer », et
 * l'échéance n'aurait pu être ni « en retard » ni « à venir » proprement.
 */
function isPastDue(invoice: LeaseInvoice, now: Date) {
  return invoice.due_date.slice(0, 10) < localDay(now)
}

/** Première facture non payée et échue, tous baux confondus — pilote la bannière d'alerte du tableau de bord. */
export function findLateLeaseInvoice(leases: LeaseSummary[], now: Date = new Date()): LeaseInvoiceInfo | null {
  for (const lease of leases) {
    for (const invoice of lease.invoices ?? []) {
      // Échue et encore due — ni payée, ni annulée, ni remboursée (statuts réels, Lot 50).
      if (invoiceView(invoice, now).payable && isPastDue(invoice, now)) {
        return { lease, invoice }
      }
    }
  }
  return null
}

/** Échéance la plus proche d'un bail qui est payable, pas encore échue et due d'ici `days` jours (bornes comprises). */
function upcomingInvoiceOf(lease: LeaseSummary, now: Date, days: number): LeaseInvoice | null {
  // Seul un bail actif (préavis compris, qui reste `active` côté API) a des loyers à payer : une
  // échéance restée `pending` sur un bail signé non payé ou terminé ne doit pas afficher « Payer ».
  if (lease.status !== 'active') return null
  const today = localDay(now)
  const limitDate = new Date(now)
  limitDate.setDate(limitDate.getDate() + days)
  const limit = localDay(limitDate)
  return sortInvoices(lease.invoices).find((invoice) => {
    const day = invoice.due_date.slice(0, 10)
    // `overdue` est posé par le serveur après le délai de grâce : jamais « à venir », quelle que soit la date.
    return invoiceView(invoice, now).payable && invoice.status !== 'overdue' && day >= today && day <= limit
  }) ?? null
}

/**
 * Prochain loyer à payer, tous baux confondus — la plus proche des échéances
 * à venir sous `days` jours. Pilote la carte « Prochain loyer » de l'accueil :
 * jusque-là, rien n'apparaissait avant que le loyer soit déjà en retard.
 */
export function findUpcomingLeaseInvoice(leases: LeaseSummary[], now: Date = new Date(), days = UPCOMING_RENT_DAYS): LeaseInvoiceInfo | null {
  let best: LeaseInvoiceInfo | null = null
  for (const lease of leases) {
    const invoice = upcomingInvoiceOf(lease, now, days)
    if (invoice && (!best || invoice.due_date.slice(0, 10) < best.invoice.due_date.slice(0, 10))) best = { lease, invoice }
  }
  return best
}

/** Clé de l'étape « loyer à venir » — l'accueil s'en sert pour ne pas répéter l'échéance déjà affichée en carte. */
export function upcomingRentStepKey(invoiceId: string) {
  return `lease-rent-${invoiceId}`
}

/** Nature de l'étape — choisit l'icône sur le tableau de bord. */
export type DashboardStepKind = 'sign' | 'pay' | 'stay' | 'waitlist' | 'request' | 'inventory' | 'apply'

export interface DashboardStep {
  key: string
  label: string
  hint: string
  cta: string
  to: string
  kind?: DashboardStepKind
  /** Échéance dépassée : la carte passe en rouge. */
  late?: boolean
}

function shortDay(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { day: 'numeric', month: 'short' })
}

/**
 * Dérive les actions concrètes disponibles à partir des seules données que
 * ce lot (IL1) récupère réellement — pas d'action inventée sur un module non
 * câblé (état des lieux, messagerie…). Les séjours courte durée confirmés
 * (en cours ou à venir) y figurent aussi : sans eux, un voyageur en plein
 * séjour lisait « Rien de particulier à faire ».
 */
export function buildNextSteps(input: {
  leases: LeaseSummary[]
  bookings: BookingSummary[]
  housingRequests: HousingRequestSummary[]
  waitlist: WaitlistEntry[]
}, now: Date = new Date()): DashboardStep[] {
  const steps: DashboardStep[] = []

  for (const lease of input.leases) {
    const unitName = lease.unit?.name ?? 'logement'
    if (lease.status === 'pending_signature') {
      steps.push({
        key: `lease-sign-${lease.id}`,
        label: `Signer votre bail — ${unitName}`,
        hint: lease.property?.name ?? '',
        cta: 'Signer',
        to: leaseSignLink(lease.id),
        kind: 'sign'
      })
    } else if (lease.status === 'signed') {
      // La double signature ne rend pas le bail actif : seul le paiement d'entrée le fait (voir IL2).
      steps.push({
        key: `lease-entry-${lease.id}`,
        label: `Payer la caution et l'avance — ${unitName}`,
        hint: lease.property?.name ?? '',
        cta: 'Payer',
        to: leaseEntryLink(lease.id),
        kind: 'pay'
      })
    } else if (lease.status === 'active') {
      // Loyer à venir sous 7 jours, un par bail ; le loyer déjà échu reste l'affaire de la bannière rouge.
      const invoice = upcomingInvoiceOf(lease, now, UPCOMING_RENT_DAYS)
      if (invoice) {
        const amount = `${Math.round(Number(invoice.amount) || 0).toLocaleString('fr-FR')} F`
        steps.push({
          key: upcomingRentStepKey(invoice.id),
          label: `Loyer du ${shortDay(invoice.due_date)} à payer — ${unitName}`,
          hint: [amount, lease.property?.name].filter(Boolean).join(' · '),
          cta: 'Payer',
          to: `/locataire/bail?lease=${lease.id}&pay=${invoice.id}`,
          kind: 'pay'
        })
      }
    }
  }

  for (const booking of input.bookings) {
    const phase = bookingPhase(booking, now)
    const place = booking.unit?.name ?? 'logement'
    const dates = `Du ${shortDay(booking.check_in)} au ${shortDay(booking.check_out)}`
    // Un hold expiré n'est plus payable : on ne le propose pas.
    if (phase === 'hold') {
      steps.push({
        key: `booking-pay-${booking.id}`,
        label: `Payer votre séjour — ${place}`,
        hint: dates,
        cta: 'Payer',
        to: bookingPayLink(booking.id),
        kind: 'pay'
      })
    } else if (phase === 'ongoing') {
      steps.push({
        key: `booking-stay-${booking.id}`,
        label: `Séjour en cours — ${place}`,
        hint: `Départ le ${shortDay(booking.check_out)}`,
        cta: 'Voir',
        to: `/locataire/reservations/${booking.id}`,
        kind: 'stay'
      })
    } else if (phase === 'upcoming') {
      steps.push({
        key: `booking-stay-${booking.id}`,
        label: `Arrivée le ${shortDay(booking.check_in)} — ${place}`,
        hint: dates,
        cta: 'Voir',
        to: `/locataire/reservations/${booking.id}`,
        kind: 'stay'
      })
    }
  }

  for (const entry of input.waitlist) {
    if (waitlistFreed(entry)) {
      // `GET /units/waitlist/mine` joint l'unité complète, `property_id` compris (colonne de l'entité) — absent du type.
      const propertyId = (entry.unit as { property_id?: string | null }).property_id
      steps.push({
        key: `waitlist-${entry.id}`,
        label: `Un logement de votre liste d'attente est disponible — ${entry.unit.name}`,
        hint: 'Réagissez vite, la place peut repartir.',
        cta: "Voir l'annonce",
        to: propertyId ? `/biens/${propertyId}?unit=${entry.unit_id}` : '/recherche',
        kind: 'waitlist'
      })
    }
  }

  for (const hr of input.housingRequests) {
    if (hr.status === 'open' && hr.response_count > 0) {
      steps.push({
        key: `hr-${hr.id}`,
        label: `${hr.response_count} réponse${hr.response_count > 1 ? 's' : ''} reçue${hr.response_count > 1 ? 's' : ''} à votre demande de logement`,
        hint: hr.description,
        cta: 'Voir',
        to: `/locataire/demandes/${hr.id}`,
        kind: 'request'
      })
    }
  }

  return steps
}

/**
 * États des lieux qui attendent la signature du locataire (Lot 52) — jusqu'ici
 * seule une notification le signalait, rien sur le tableau de bord.
 */
export function inventorySignSteps(items: { inv: { id: string; type: string; status: string; tenant_signature: string | null }; place: string }[]): DashboardStep[] {
  return items
    .filter(({ inv }) => inv.status === 'pending_signature' && !inv.tenant_signature)
    .map(({ inv, place }) => ({
      key: `edl-sign-${inv.id}`,
      label: `Signer l'état des lieux ${inv.type === 'exit' ? 'de sortie' : "d'entrée"} — ${place}`,
      hint: 'Relisez-le avant de signer : il sert de référence pour la caution.',
      cta: 'Relire et signer',
      to: `/locataire/edl?inventory=${inv.id}`,
      kind: 'inventory' as const
    }))
}

/** Loyers échus et encore dus : une étape par bail, sur sa plus ancienne échéance. */
export function lateRentSteps(leases: LeaseSummary[], now: Date = new Date()): DashboardStep[] {
  return leases.flatMap(lease => {
    const info = findLateLeaseInvoice([{ ...lease, invoices: sortInvoices(lease.invoices ?? []) }], now)
    if (!info) return []
    return [{
      key: `lease-late-${info.invoice.id}`,
      label: `Loyer en retard — ${lease.unit?.name ?? 'logement'}`,
      hint: `${Math.round(Number(info.invoice.amount) || 0).toLocaleString('fr-FR')} F · à payer depuis le ${shortDay(info.invoice.due_date)}`,
      cta: 'Payer',
      to: `/locataire/bail?lease=${lease.id}&pay=${info.invoice.id}`,
      kind: 'pay' as const,
      late: true
    }]
  })
}

/**
 * Ordre de l'accueil : ce qui se perd le plus vite d'abord. Un séjour réservé se libère au bout de
 * 15 minutes ; viennent ensuite le loyer en retard, les signatures, la caution, le loyer à venir,
 * puis les occasions (logement libéré, visite faite, réponses à une demande).
 */
function homeRank(s: DashboardStep): number {
  if (s.key.startsWith('booking-pay-')) return 0
  if (s.late) return 1
  if (s.kind === 'sign') return 2
  if (s.key.startsWith('lease-entry-')) return 3
  if (s.kind === 'inventory') return 4
  if (s.kind === 'pay') return 5
  if (s.kind === 'waitlist') return 6
  if (s.kind === 'apply') return 7
  return 8
}

/**
 * Tout ce qui attend le locataire, le plus urgent en tête : l'accueil n'en montre qu'un.
 * Les séjours à venir ou en cours n'y sont pas (rien à faire) : ils sont dans « Mon logement ».
 * `journeys` apporte la seule action qui manque aux autres sources : candidater après une visite.
 */
export function buildHomeTodos(input: Parameters<typeof buildNextSteps>[0] & { inventorySteps: DashboardStep[]; journeys: Journey[] }, now: Date = new Date()): DashboardStep[] {
  const apply: DashboardStep[] = input.journeys
    .filter(j => j.kind === 'location' && j.urgency === 'action' && j.action?.to.startsWith('/biens/'))
    .map(j => ({ key: `apply-${j.key}`, label: `Candidater — ${j.title}`, hint: 'Visite faite : si le logement vous plaît, envoyez votre candidature.', cta: j.action!.label, to: j.action!.to, kind: 'apply' }))
  const all = [...lateRentSteps(input.leases, now), ...input.inventorySteps, ...buildNextSteps(input, now), ...apply]
  return all.filter(s => s.kind !== 'stay').sort((a, b) => homeRank(a) - homeRank(b))
}

/** Baux où l'on habite vraiment : en préparation, le bail est une démarche ; terminé, il est dans « Ma location ». */
export function currentLeases(leases: LeaseSummary[]): LeaseSummary[] {
  return leases.filter(l => ['active', 'notice', 'inconsistent'].includes(leasePhase(l)))
}
