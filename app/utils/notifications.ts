import type { NotificationItem } from '../types/tenant'

/** Message reçu : déjà compté dans « Messages ». La cloche ne le répète pas. */
export function isMessageNotification(n: Pick<NotificationItem, 'metadata'>): boolean {
  return typeof n.metadata?.conversation_id === 'string' && typeof n.metadata?.sender_id === 'string'
}

/** Notifications non lues qui portent au moins une de ces clés (ex. `leaseId` pour « Baux »). */
export function unreadWithKeys(items: NotificationItem[], keys: string[]): NotificationItem[] {
  return items.filter(n => !n.isRead && keys.some(k => typeof n.metadata?.[k] === 'string'))
}
