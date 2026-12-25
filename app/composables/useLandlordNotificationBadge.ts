import { unreadWithKeys } from '~/utils/notifications'

/**
 * Badge « non lus » d'une rubrique du menu (Pro, Locataire, Artisan, malgré le nom historique de ce
 * fichier) : les notifications non lues qui portent une de ces clés de metadata (ex. `bookingId`,
 * `leaseId`, `inventoryId`, `signalId`, `requestId`, `artisan_request_id`, `partnership_id`,
 * `waitlistId`, `transactionId`, `invoiceId`, vérifiées en direct sur `GET /notifications`).
 * Même liste que la cloche (useNotifications) : lire une notification d'un côté met l'autre à jour.
 * Utilisé pour toute rubrique sans statut « en attente de moi » exploitable côté API.
 */
export function useLandlordNotificationBadge(metadataKeys: string | string[]) {
  const keys = Array.isArray(metadataKeys) ? metadataKeys : [metadataKeys]
  const { items, refresh, markRead } = useNotifications()
  const count = computed(() => unreadWithKeys(items.value, keys).length)

  /** Relit d'abord la liste : sur une navigation rapide, la première lecture n'est pas toujours finie. */
  async function markAllSeen() {
    await refresh()
    await markRead(unreadWithKeys(items.value, keys).map(n => n.id))
  }

  return { count, refresh, markAllSeen }
}
