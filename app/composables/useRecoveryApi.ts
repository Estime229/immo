import type { RecoveryList, RecoveryRequest } from '~/types/recovery'
import { ApiRequestError } from '~/utils/authenticatedFetcher'

/** Dossiers de recouvrement du propriétaire. */
export function useRecoveryApi() {
  const api = useApi()

  /** `null` : API pas encore à jour, la fonction reste cachée. */
  async function list(leaseId?: string): Promise<RecoveryList | null> {
    try {
      return await api.get<RecoveryList>('/bailiff/dossiers', leaseId ? { lease_id: leaseId } : undefined)
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 404) return null
      throw e
    }
  }

  function request(leaseId: string) {
    return api.post<RecoveryRequest>(`/bailiff/generate-dossier/${leaseId}`)
  }

  return { list, request }
}
