import type { NotificationChannel, NotificationPreferences } from '~/types/profile'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Canaux de notification d'un compte : lecture, et bascule d'un canal à la fois. */
export function useNotificationPrefs() {
  const settingsApi = useSettingsApi()
  const prefs = ref<NotificationPreferences | null>(null)
  const state = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
  const toggling = ref<NotificationChannel | null>(null)
  /** Échec dit sous le canal concerné ; l'interrupteur reste à son état réel. */
  const failed = ref<{ channel: NotificationChannel; message: string } | null>(null)

  async function load() {
    state.value = 'loading'
    try {
      prefs.value = await settingsApi.fetchNotificationPrefs()
      state.value = 'success'
    } catch {
      state.value = 'error'
    }
  }
  async function toggle(channel: NotificationChannel) {
    if (!prefs.value || toggling.value) return
    const next = !prefs.value[channel]
    toggling.value = channel
    failed.value = null
    try {
      await settingsApi.toggleNotificationChannel(channel, next)
      prefs.value[channel] = next
    } catch (e) {
      const fallback = "Le réglage n'a pas pu être enregistré."
      failed.value = { channel, message: e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback }
    } finally {
      toggling.value = null
    }
  }
  onMounted(load)
  return { prefs, state, toggling, failed, load, toggle }
}
