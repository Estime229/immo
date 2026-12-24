import type { WaitlistEntry } from '../types/tenant'

/**
 * Inscription encore utile : la personne sera prévenue. L'API prévient une seule fois
 * (`notified_at`) ; ensuite, si le logement est repris, il faut se réinscrire.
 */
export function waitlistPending(entry: Pick<WaitlistEntry, 'notified_at'> | null): boolean {
  return !!entry && !entry.notified_at
}

/** Prévenu, et le logement est toujours libre : c'est le moment de candidater. */
export function waitlistFreed(entry: Pick<WaitlistEntry, 'notified_at'> & { unit: Pick<WaitlistEntry['unit'], 'unit_status'> | null }): boolean {
  return !!entry.notified_at && entry.unit?.unit_status === 'available'
}

/** Pourquoi un logement ne prend pas de candidature, sur son annonce. */
export function takenUnitLabel(status: string): string {
  switch (status) {
    case 'notice_given': return 'Le locataire actuel va partir, mais ce logement n\'est pas encore libre.'
    case 'coming_soon': return 'Ce logement sera bientôt disponible.'
    case 'maintenance': return 'Ce logement est en travaux.'
    default: return 'Ce logement est déjà loué.'
  }
}
