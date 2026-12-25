import type { NotificationItem } from '~/types/tenant'
import type { FetchState } from '~/utils/fetchState'
import { isMessageNotification } from '~/utils/notifications'

/** Lecture en cours, partagée : la cloche et les badges du menu demandent la même liste au même moment. */
let inFlight: Promise<void> | null = null

/**
 * Notifications du compte : une seule liste pour la cloche et les badges du menu, qui ne peuvent
 * donc plus se contredire. Les messages reçus n'y sont pas : « Messages » a son propre compteur.
 */
export function useNotifications() {
  const items = useState<NotificationItem[]>('notifications', () => [])
  const state = useState<FetchState>('notificationsState', () => 'idle')
  const api = useNotificationsApi()

  function refresh(): Promise<void> {
    inFlight ??= (async () => {
      if (state.value !== 'success') state.value = 'loading'
      try {
        items.value = (await api.list()).filter(n => !isMessageNotification(n))
        state.value = 'success'
      } catch {
        // Une liste déjà affichée reste : le prochain passage réessaiera.
        if (state.value !== 'success') state.value = 'error'
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  }

  /** Marquées lues tout de suite ; celles que l'API refuse redeviennent non lues. */
  async function markRead(ids: string[]) {
    const wanted = new Set(items.value.filter(n => ids.includes(n.id) && !n.isRead).map(n => n.id))
    if (!wanted.size) return
    items.value = items.value.map(n => (wanted.has(n.id) ? { ...n, isRead: true } : n))
    const list = [...wanted]
    const results = await Promise.allSettled(list.map(id => api.markRead(id)))
    const failed = new Set(list.filter((_, i) => results[i]!.status === 'rejected'))
    if (failed.size) items.value = items.value.map(n => (failed.has(n.id) ? { ...n, isRead: false } : n))
  }

  async function markAllRead() {
    await api.markAllRead()
    items.value = items.value.map(n => ({ ...n, isRead: true }))
  }

  /** Relecture légère (60 s, onglet visible seulement), lancée par la cloche. */
  function startPolling(intervalMs = 60000) {
    void refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    const timer = setInterval(onVisible, intervalMs)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }

  return { items, state, refresh, markRead, markAllRead, startPolling }
}
