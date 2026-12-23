import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Enregistrement d'une fenêtre : un seul envoi à la fois ; en cas de refus, elle reste ouverte et dit pourquoi. */
export function useSubmit() {
  const busy = ref(false)
  const error = ref('')

  /** `true` si tout s'est bien passé. */
  async function submit(run: () => Promise<unknown>, fallback = "L'enregistrement a échoué. Réessayez."): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    error.value = ''
    try {
      await run()
      return true
    } catch (e) {
      error.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
      return false
    } finally {
      busy.value = false
    }
  }
  return { busy, error, submit }
}
