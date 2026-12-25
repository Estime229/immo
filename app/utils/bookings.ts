import { deriveHoldCountdown } from './bookingHold'
import { frDate } from './dates'

type BookingLike = { status: 'pending_payment' | 'confirmed' | 'cancelled'; check_in: string; check_out: string; expires_at?: string | null }

/**
 * Phase d'un séjour — l'API n'a que trois statuts (`pending_payment`,
 * `confirmed`, `cancelled`) : un séjour terminé reste « confirmée » pour
 * toujours, et un hold expiré devient « annulée » comme une vraie annulation.
 * Dates comparées au jour près (`check_in`/`check_out` sont des dates sans heure).
 */
export type BookingPhase = 'hold' | 'hold_expired' | 'upcoming' | 'ongoing' | 'past' | 'cancelled'

function localIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function bookingPhase(b: BookingLike, now: Date = new Date()): BookingPhase {
  if (b.status === 'cancelled') return 'cancelled'
  if (b.status === 'pending_payment') return deriveHoldCountdown(b.expires_at ?? null, now)?.expired ? 'hold_expired' : 'hold'
  const today = localIso(now)
  if (b.check_in.slice(0, 10) > today) return 'upcoming'
  if (b.check_out.slice(0, 10) > today) return 'ongoing'
  return 'past'
}

export const PHASE_LABEL: Record<BookingPhase, string> = {
  hold: 'À payer',
  hold_expired: 'Délai de paiement dépassé',
  upcoming: 'Confirmé',
  ongoing: 'Séjour en cours',
  past: 'Séjour terminé',
  cancelled: 'Annulé ou expiré'
}

export const PHASE_TONE: Record<BookingPhase, 'ok' | 'warn' | 'danger' | 'neutral'> = {
  hold: 'warn',
  hold_expired: 'neutral',
  upcoming: 'ok',
  ongoing: 'ok',
  past: 'neutral',
  cancelled: 'neutral'
}

/** Prolonger n'a de sens que pour un séjour confirmé pas encore terminé. */
export function canExtend(b: BookingLike, now: Date = new Date()): boolean {
  const p = bookingPhase(b, now)
  return p === 'upcoming' || p === 'ongoing'
}

/**
 * Première date de départ possible pour une prolongation : l'API applique le
 * séjour minimum du logement **au segment ajouté seul** (constaté en live :
 * +1 nuit refusée avec « Séjour minimum : 2 nuit(s) » sur un logement à 2 nuits min.).
 */
export function minExtensionCheckOut(checkOut: string, minStayDays?: number | null): string {
  const d = new Date(`${checkOut.slice(0, 10)}T12:00:00`)
  d.setDate(d.getDate() + Math.max(1, minStayDays ?? 1))
  return localIso(d)
}

/**
 * Ce que l'hôte a réellement perçu : total − réduction − récompense parrain,
 * dont une part retenue jusqu'au départ (`retained_amount`). Vérifié en live :
 * 30 000 − 3 000 (−10 %) = 27 000, dont 21 600 crédités et 5 400 retenus (20 %).
 */
export function hostAmounts(b: { total_price: string; discount_amount?: string | null; reward_amount?: string | null; retained_amount?: string | null; retention_released_at?: string | null }) {
  const paid = Number(b.total_price) - Number(b.discount_amount ?? 0)
  const net = paid - Number(b.reward_amount ?? 0)
  const retained = Number(b.retained_amount ?? 0)
  const released = !!b.retention_released_at
  return { paid, net, retained, received: released ? net : net - retained, released }
}

/** Les trois vues de la liste : ce qui est à venir (à payer et en cours compris), ce qui est passé, ce qui n'a pas eu lieu. */
export type BookingTab = 'upcoming' | 'past' | 'cancelled'
export function bookingTabOf(phase: BookingPhase): BookingTab {
  if (phase === 'past') return 'past'
  return phase === 'cancelled' || phase === 'hold_expired' ? 'cancelled' : 'upcoming'
}

function noon(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00`)
}

/** « 13 – 16 janv. », « 30 janv. – 2 févr. » ; l'année seulement si ce n'est pas celle en cours. */
export function stayRange(checkIn: string, checkOut: string, now: Date = new Date()): string {
  const a = noon(checkIn)
  const b = noon(checkOut)
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
  const year = b.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' as const }
  return `${frDate(a, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${frDate(b, { day: 'numeric', month: 'short', ...year })}`
}

export function nightsOf(b: { nights?: number; check_in: string; check_out: string }): number {
  return b.nights ?? Math.round((noon(b.check_out).getTime() - noon(b.check_in).getTime()) / 86400000)
}

/** Où en est le séjour, en quelques mots, selon qui lit : c'est au locataire de payer, le propriétaire attend. */
export function bookingState(b: BookingLike, side: 'landlord' | 'tenant', now: Date = new Date()): { text: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' } {
  switch (bookingPhase(b, now)) {
    case 'hold': {
      if (side === 'landlord') return { text: 'Attend le paiement', tone: 'warn' }
      const left = deriveHoldCountdown(b.expires_at ?? null, now)?.minutesRemaining
      return { text: left ? `À payer dans les ${left} min` : 'À payer', tone: 'danger' }
    }
    case 'hold_expired': return { text: 'Non payé, dates libérées', tone: 'neutral' }
    case 'upcoming': {
      const days = Math.round((noon(b.check_in).getTime() - noon(localIso(now)).getTime()) / 86400000)
      return { text: days === 1 ? 'Arrivée demain' : `Arrivée dans ${days} jours`, tone: 'ok' }
    }
    case 'ongoing': return { text: `En cours, départ le ${frDate(noon(b.check_out), { day: 'numeric', month: 'short' })}`, tone: 'ok' }
    case 'past': return { text: 'Terminé', tone: 'neutral' }
    default: return { text: 'Annulé ou non payé', tone: 'neutral' }
  }
}
