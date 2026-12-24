import type { MyReview, ReviewItem, ReviewStats } from '~/types/property'

/**
 * Avis d'un bien, laissés après une visite réalisée : un seul par visite, sans modification ni
 * suppression côté API. Les séjours n'en ont pas encore (l'API ne note que les visites).
 */
export function useReviewsApi() {
  const pub = usePublicApi()
  const api = useApi()

  async function fetchByProperty(propertyId: string) {
    return pub.get<ReviewItem[]>(`/reviews/property/${propertyId}`)
  }

  async function fetchPropertyStats(propertyId: string) {
    return pub.get<ReviewStats>(`/reviews/property/${propertyId}/stats`)
  }

  async function fetchMine() {
    return api.get<MyReview[]>('/reviews/my')
  }

  async function create(payload: { visit_id: string; rating: number; comment?: string }) {
    return api.post<MyReview>('/reviews', payload)
  }

  return { fetchByProperty, fetchPropertyStats, fetchMine, create }
}
