import type { PropertySearchPage, PropertySearchResult, UnitSearchResult } from '~/types/property'
import type { CreatePoiPayload, CreatePropertyPayload, CreateUnitPayload, MediaItem, PointOfInterest, UpdatePropertyPayload, UpdateUnitPayload, UploadImageResult } from '~/types/landlordProperty'

/**
 * Gestion des biens du propriétaire — voir 13-INTEGRATION-PRO-ET-ARTISAN.md, IP2.
 * La lecture d'un bien précis réutilise `GET /property/:id`, la même route
 * publique que la fiche logement (I4) — fonctionne aussi bien pour un bien
 * non listé publiquement, tant qu'on en connaît l'id.
 */
export function useLandlordPropertiesApi() {
  const api = useApi()
  const teamContext = useTeamContext()

  /**
   * Mes biens. Quand on agit pour une équipe (bascule dans l'en-tête), l'API ne renvoie que les biens
   * assignés à notre poste dans cette équipe ; sinon, nos biens et ceux gérés au titre d'un mandat.
   */
  async function fetchMine(filters: { city?: string; status?: string; page?: number; limit?: number } = {}) {
    const teamId = teamContext.value
    return api.get<PropertySearchPage>('/property/owner/me', teamId ? { ...filters, team_id: teamId } : filters)
  }

  /** Ouvert à un compte pas encore vérifié : l'API cache ses biens aux locataires jusqu'à la validation (#106). */
  async function create(payload: CreatePropertyPayload) {
    return api.post<PropertySearchResult>('/property', payload)
  }

  async function update(id: string, payload: UpdatePropertyPayload) {
    return api.patch<PropertySearchResult>(`/property/${id}`, payload)
  }

  async function remove(id: string) {
    return api.delete<{ success: boolean }>(`/property/${id}`)
  }

  async function createUnit(propertyId: string, payload: CreateUnitPayload) {
    return api.post<UnitSearchResult>(`/property/${propertyId}/units`, payload)
  }

  async function updateUnit(propertyId: string, unitId: string, payload: UpdateUnitPayload) {
    return api.patch<UnitSearchResult>(`/property/${propertyId}/units/${unitId}`, payload)
  }

  async function removeUnit(propertyId: string, unitId: string) {
    return api.delete<{ success: boolean }>(`/property/${propertyId}/units/${unitId}`)
  }

  /** Deux étapes : upload du fichier (retourne une URL), puis rattachement de cette URL au bien. */
  async function uploadImage(file: File) {
    const formData = new FormData()
    formData.append('image', file)
    return api.post<UploadImageResult>('/property/upload-image', formData)
  }

  async function addMedia(propertyId: string, url: string, opts: { isPrimary?: boolean; rank?: number } = {}) {
    return api.post<MediaItem>('/property/media', { property_id: propertyId, url, type: 'image', is_primary: opts.isPrimary, rank: opts.rank })
  }

  /** Points d'intérêt autour du bien (mosquée, bar, école…) — routes `/properties/:id/pois`, jamais branchées avant le Lot 45. */
  async function listPois(propertyId: string) {
    return api.get<PointOfInterest[]>(`/properties/${propertyId}/pois`)
  }

  async function addPoi(propertyId: string, payload: CreatePoiPayload) {
    return api.post<PointOfInterest>(`/properties/${propertyId}/pois`, payload)
  }

  async function removePoi(propertyId: string, poiId: string) {
    return api.delete<unknown>(`/properties/${propertyId}/pois/${poiId}`)
  }

  return { fetchMine, create, update, remove, createUnit, updateUnit, removeUnit, uploadImage, addMedia, listPois, addPoi, removePoi }
}
