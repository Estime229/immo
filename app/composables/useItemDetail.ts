import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Un élément d'une liste (séjour, visite, candidature, demande) ouvert dans sa page. L'API n'a pas
 * toujours de lecture à l'unité : on relit la liste. L'heure avance toute seule (`now`) : un délai
 * de paiement ou une visite passée se voient sans recharger.
 */
export function useItemDetail<T extends { id: string }>(id: string, fetchAll: () => Promise<T[]>) {
  const item = ref<T | null>(null) as Ref<T | null>
  const state = ref<'loading' | 'success' | 'missing' | 'error'>('loading')
  const error = ref('')
  const now = ref(new Date())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => { timer = setInterval(() => { now.value = new Date() }, 15000) })
  onUnmounted(() => { if (timer) clearInterval(timer) })

  async function load() {
    if (!item.value) state.value = 'loading'
    try {
      item.value = (await fetchAll()).find(b => b.id === id) ?? null
      state.value = item.value ? 'success' : 'missing'
    } catch {
      // Rechargement raté : on garde ce qui est à l'écran.
      if (!item.value) state.value = 'error'
    }
  }
  function setError(e: unknown, fallback: string) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
  }
  return { item, state, error, now, load, setError }
}
