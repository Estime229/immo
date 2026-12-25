import type { Deposit, DepositClaimPayload } from '~/types/deposit'
import { ApiRequestError } from '~/utils/authenticatedFetcher'

/** Restitution de la caution. Chaque action renvoie la restitution à jour. */
export function useDepositsApi() {
  const api = useApi()
  const config = useRuntimeConfig()

  /** API pas encore à jour : la route n'existe pas. On fait comme si aucune restitution n'était ouverte. */
  async function orElse<T>(call: Promise<T>, fallback: T): Promise<T> {
    try {
      return await call
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 404) return fallback
      throw e
    }
  }

  function fetchMine() {
    return orElse(api.get<Deposit[]>('/deposits/my'), [])
  }

  /** `null` : bail en cours, ou ancien bail sans caution encaissée par Ekaaro. */
  async function fetchByLease(leaseId: string) {
    return (await orElse(api.get<{ deposit: Deposit | null }>(`/deposits/lease/${leaseId}`), { deposit: null })).deposit
  }

  function claim(id: string, payload: DepositClaimPayload) {
    return api.post<Deposit>(`/deposits/${id}/claim`, payload)
  }

  function release(id: string) {
    return api.post<Deposit>(`/deposits/${id}/release`)
  }

  function answer(id: string, payload: { accept: boolean; message?: string }) {
    return api.post<Deposit>(`/deposits/${id}/answer`, payload)
  }

  /** Équipe Ekaaro (`manage:leases`) : les désaccords, les plus anciens en tête. */
  function fetchDisputed(page = 1, limit = 100) {
    return orElse(api.get<{ data: Deposit[]; total: number }>('/deposits/admin', { status: 'disputed', page, limit }), { data: [], total: 0 })
  }

  function decide(id: string, payload: { retained_amount: number; note: string }) {
    return api.post<Deposit>(`/deposits/${id}/decide`, payload)
  }

  function photoUrl(id: string, index: number) {
    return `${config.public.apiProxyBase}/deposits/${id}/photos/${index}/download`
  }

  return { fetchMine, fetchByLease, claim, release, answer, fetchDisputed, decide, photoUrl }
}
