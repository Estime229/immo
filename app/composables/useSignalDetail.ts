import type { SignalSummary } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { isStaleTransition } from '~/utils/signals'

/** Un signalement ouvert dans sa page (propriétaire ou locataire) : lecture, rechargement, message d'erreur. */
export function useSignalDetail(id: string) {
  const signalsApi = useSignalsApi()
  const signal = ref<SignalSummary | null>(null)
  /** `missing` (supprimé, ou pas à ce compte) et `error` (réseau, serveur) sont deux écrans différents. */
  const state = ref<'loading' | 'success' | 'missing' | 'error'>('loading')
  const error = ref('')

  async function load() {
    if (!signal.value) state.value = 'loading'
    try {
      signal.value = await signalsApi.get(id)
      state.value = 'success'
    } catch (e) {
      // Rechargement raté : on garde ce qui est à l'écran.
      if (signal.value) return
      state.value = e instanceof ApiRequestError && [400, 403, 404].includes(e.status ?? 0) ? 'missing' : 'error'
    }
  }

  function setError(e: unknown, fallback: string) {
    const message = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
    error.value = isStaleTransition(message) ? 'Ce signalement a changé entre-temps : la page vient d\'être mise à jour.' : message
  }

  return { signal, state, error, load, setError }
}
