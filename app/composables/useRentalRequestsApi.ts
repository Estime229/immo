import type { RentalRequestSummary } from '~/types/tenant'

/**
 * Candidatures (`/rental/requests`). Postuler ne demande aucune pièce : l'identité
 * est vérifiée à la signature du bail (décision du 21/12/2026). Accepter crée le brouillon de bail et refuse les
 * autres candidatures en attente (leurs auteurs sont notifiés) ; le logement ne
 * passe occupé qu'au paiement d'entrée du bail (correctifs backend du 06/10/2026).
 * Lot 51 (#66) : ni refus explicite ni nouvelle candidature ne notifiaient
 * personne — corrigé dans la même branche backend, mise en production à confirmer.
 */
export function useRentalRequestsApi() {
  const api = useApi()

  async function fetchMine(side: 'tenant' | 'landlord' = 'tenant') {
    return api.get<RentalRequestSummary[]>('/rental/requests', { for: side })
  }

  async function create(payload: { unit_id: string; message?: string; desired_move_in_at?: string }) {
    return api.post<RentalRequestSummary>('/rental/requests', payload)
  }

  async function accept(id: string) {
    return api.patch<RentalRequestSummary>(`/rental/requests/${id}/accept`)
  }

  async function reject(id: string) {
    return api.patch<RentalRequestSummary>(`/rental/requests/${id}/reject`)
  }

  /** Le candidat retire lui-même sa candidature — réservé au statut `pending` côté API (#69). */
  async function withdraw(id: string) {
    return api.patch<RentalRequestSummary>(`/rental/requests/${id}/withdraw`)
  }

  return { fetchMine, create, accept, reject, withdraw }
}
