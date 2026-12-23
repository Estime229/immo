import { describe, expect, it } from 'vitest'
import { isMessageNotification, unreadWithKeys } from '../app/utils/notifications'
import type { NotificationItem } from '../app/types/tenant'

const notif = (id: string, metadata: Record<string, unknown> | null, isRead = false): NotificationItem => ({ id, title: { fr: '' }, message: { fr: '' }, type: 'INFO', isRead, createdAt: '', metadata })

describe('notifications', () => {
  it('écarte les messages reçus, déjà comptés dans « Messages »', () => {
    expect(isMessageNotification(notif('1', { conversation_id: 'c', sender_id: 'u' }))).toBe(true)
    // Une réponse à une demande de logement porte aussi une conversation : elle reste dans la cloche.
    expect(isMessageNotification(notif('2', { housing_request_id: 'h', conversation_id: 'c' }))).toBe(false)
    expect(isMessageNotification(notif('3', null))).toBe(false)
  })
  it('compte les non lues d\'une rubrique', () => {
    const list = [notif('1', { leaseId: 'l' }), notif('2', { leaseId: 'l' }, true), notif('3', { signalId: 's' }), notif('4', null)]
    expect(unreadWithKeys(list, ['leaseId']).map(n => n.id)).toEqual(['1'])
    expect(unreadWithKeys(list, ['leaseId', 'signalId']).map(n => n.id)).toEqual(['1', '3'])
  })
})
