import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Ce que la fenêtre de confirmation affiche, et l'action qu'elle lance. */
export interface ConfirmRequest {
  title: string
  text: string
  confirm: string
  keep?: string
  tone?: 'danger' | 'primary'
  /** Message si l'API ne dit pas pourquoi elle refuse. */
  fallback: string
  run: () => Promise<unknown>
}

/** Une seule fenêtre `CoreConfirmModal` pour toutes les confirmations d'une page. En cas d'échec, elle reste ouverte et dit pourquoi. */
export function useConfirmAction() {
  const request = shallowRef<ConfirmRequest | null>(null)
  const busy = ref(false)
  const error = ref('')

  function ask(r: ConfirmRequest) {
    error.value = ''
    request.value = r
  }
  function close() {
    if (!busy.value) request.value = null
  }
  async function confirm() {
    const r = request.value
    if (!r || busy.value) return
    busy.value = true
    error.value = ''
    try {
      await r.run()
      request.value = null
    } catch (e) {
      error.value = e instanceof ApiRequestError ? errorText(e.mapped, r.fallback) : r.fallback
    } finally {
      busy.value = false
    }
  }
  return { request, busy, error, ask, close, confirm }
}
