/**
 * Liens directs vers l'action à faire, partagés par le tableau de bord et « Mes démarches » :
 * « Signer » ouvre la fenêtre de signature, « Payer » celle du paiement du séjour, et la caution
 * amène au bloc de paiement de l'écran du bail. Les pages visées lisent ces paramètres
 * (bail.vue : `sign`, ancre `#paiement-entree` ; reservations.vue : `pay`).
 */
export const LEASE_ENTRY_ANCHOR = 'paiement-entree'

export function leaseSignLink(leaseId: string): string {
  return `/locataire/bail?lease=${leaseId}&sign=1`
}

export function leaseEntryLink(leaseId: string): string {
  return `/locataire/bail?lease=${leaseId}#${LEASE_ENTRY_ANCHOR}`
}

export function bookingPayLink(bookingId: string): string {
  return `/locataire/reservations?booking=${bookingId}&pay=1`
}
