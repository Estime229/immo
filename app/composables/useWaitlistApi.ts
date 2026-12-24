import type { WaitlistEntry } from '~/types/tenant'
import type { LandlordWaitlistEntry } from '~/types/property'

export function useWaitlistApi() {
  const api = useApi()

  async function fetchMine() {
    return api.get<WaitlistEntry[]>('/units/waitlist/mine')
  }

  /** Être prévenu quand un logement se libère. 409 si déjà inscrit ; une seule notification par inscription. */
  async function join(unitId: string) {
    return api.post<{ id: string }>(`/units/${unitId}/waitlist`, {})
  }

  /** Côté propriétaire — voir 13-INTEGRATION-PRO-ET-ARTISAN.md, IP-tarifs. Forme de réponse non documentée par le Swagger, déduite par analogie (voir LandlordWaitlistEntry). */
  async function fetchForUnit(unitId: string) {
    return api.get<LandlordWaitlistEntry[]>(`/units/${unitId}/waitlist`)
  }

  /** Le locataire quitte la liste, ou le propriétaire retire une inscription (`leave` autorise l'intéressé, le propriétaire ou un admin — vérifié en live, 204). */
  async function removeEntry(unitId: string, tenantId: string) {
    return api.delete<unknown>(`/units/${unitId}/waitlist/${tenantId}`)
  }

  return { fetchMine, join, fetchForUnit, removeEntry }
}
