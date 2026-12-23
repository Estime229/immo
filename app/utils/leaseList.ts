import { formatFcfaShort } from '../composables/useProperties'
import type { LeaseSummary } from '../types/tenant'
import { frDate } from './dates'
import { overdueSummary } from './leaseOverdue'
import { cancelUnpaidState, invoiceView, leasePhase, noticeDepartureDate, RENT_SUFFIX, sortInvoices, type LeasePhase } from './leases'

export interface LeaseLine {
  /** Ce qui se passe, en quelques mots. */
  text: string
  /** Précision : loyer, date ou suite à donner. */
  detail: string
  tone: 'danger' | 'warn' | 'ok' | 'neutral'
  /** Ordre dans la liste : 0 = argent en retard, puis ce qui attend le propriétaire, puis le reste. */
  rank: number
}

const CLOSED: LeasePhase[] = ['terminated', 'cancelled_unpaid', 'withdrawn']
export function isClosedLease(l: LeaseSummary): boolean {
  return CLOSED.includes(leasePhase(l))
}

function shortDate(iso: string): string {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * Ligne d'un bail pour le propriétaire. Un loyer en retard passe devant la phase : avant, la liste
 * disait « Actif » alors que deux échéances manquaient. Préavis compris, les loyers restant dus
 * jusqu'au départ. Une échéance passée que le serveur ne compte pas encore en retard (délai de
 * grâce) est « attendue », jamais « à jour ».
 */
export function landlordLeaseLine(l: LeaseSummary, now: Date = new Date()): LeaseLine {
  const phase = leasePhase(l)
  const rent = `${formatFcfaShort(Number(l.signed_rent))} ${RENT_SUFFIX[l.billing_frequency ?? 'monthly']}`
  const departure = noticeDepartureDate(l)

  if (phase === 'active' || phase === 'notice') {
    const late = overdueSummary(l.invoices)
    if (late.count) {
      return {
        text: late.count > 1 ? `${late.count} échéances en retard` : 'Loyer en retard',
        detail: `${formatFcfaShort(late.total)} à recevoir`,
        tone: 'danger',
        rank: 0
      }
    }
  }
  switch (phase) {
    case 'inconsistent': return { text: 'Statut incohérent', detail: 'Contactez le support', tone: 'danger', rank: 1 }
    case 'draft': return { text: 'Brouillon', detail: 'À relire puis envoyer', tone: 'warn', rank: 2 }
    case 'awaiting_entry': return cancelUnpaidState(l, now)?.allowed
      ? { text: 'Caution et avance impayées', detail: 'Vous pouvez annuler le bail', tone: 'warn', rank: 2 }
      : { text: 'Attend la caution et l\'avance', detail: rent, tone: 'warn', rank: 4 }
    case 'notice': return { text: departure ? `Départ le ${shortDate(departure)}` : 'Préavis donné', detail: 'État des lieux de sortie à prévoir', tone: 'warn', rank: 3 }
    case 'awaiting_tenant': return { text: 'Attend la signature du locataire', detail: rent, tone: 'warn', rank: 4 }
    case 'active': {
      const expected = sortInvoices(l.invoices).find(i => i.status !== 'overdue' && invoiceView(i, now).label === 'En retard')
      if (expected) return { text: `Loyer attendu depuis le ${frDate(new Date(`${expected.due_date.slice(0, 10)}T12:00:00`), { day: 'numeric', month: 'short' })}`, detail: rent, tone: 'warn', rank: 3 }
      return { text: 'Loyer à jour', detail: rent, tone: 'ok', rank: 5 }
    }
    case 'terminated': return { text: l.end_date ? `Terminé le ${shortDate(l.end_date)}` : 'Terminé', detail: rent, tone: 'neutral', rank: 6 }
    case 'cancelled_unpaid': return { text: 'Annulé', detail: 'Caution et avance non payées', tone: 'neutral', rank: 6 }
    default: return { text: 'Annulé', detail: 'Avant la signature du locataire', tone: 'neutral', rank: 6 }
  }
}

/** Ce qui demande une action en premier, puis le plus récent. */
export function sortLeasesForLandlord<T extends LeaseSummary>(list: T[], now: Date = new Date()): T[] {
  return [...list].sort((a, b) => landlordLeaseLine(a, now).rank - landlordLeaseLine(b, now).rank || b.start_date.localeCompare(a.start_date))
}
