import type { HousingRequestOpenItem, HousingRequestResponse, HousingRequestRespondResult, HousingRequestSummary, MyHousingRequestResponse, PaginatedResult } from '~/types/tenant'

export interface CreateHousingRequestPayload {
  description: string
  city_id?: string
  neighborhood_id?: string
  budget_min?: number
  budget_max?: number
  move_in_date?: string
  min_bedrooms?: number
  unit_type_reference_id?: string
  desired_billing_frequency?: string
  desired_furnished_level?: string
}

/**
 * Filtres de `GET /housing-requests/open` (#35). Ville, quartier, type de logement
 * et fréquence : égalité stricte, une demande qui ne les précise pas est écartée.
 * Loyer, chambres et ameublement décrivent ce que le propriétaire peut proposer :
 * une demande qui ne précise pas le critère reste affichée.
 */
export interface OpenHousingRequestsFilters {
  city_id?: string
  neighborhood_id?: string
  /** UUID de la référence UNIT_TYPE (pas le code). */
  unit_type_reference_id?: string
  desired_billing_frequency?: string
  /** Ne garde que les demandes dont le budget max couvre au moins ce montant. */
  min_budget?: number
  /** Ne garde que les demandes dont le budget min reste sous ce montant. */
  max_budget?: number
  /** Chambres proposées : ne garde que les demandes qui n'en veulent pas plus. */
  min_bedrooms?: number
  /** Code FURNISHED_LEVEL proposé. */
  desired_furnished_level?: string
  page?: number
  limit?: number
}

/**
 * Module demandes de logement — voir 12-INTEGRATION-LOCATAIRE.md, IL6.
 * Depuis le Lot 47 le formulaire envoie aussi ville, quartier, type,
 * fréquence et ameublement : ville et fréquence sont les deux seuls filtres
 * que les propriétaires peuvent appliquer (`GET /open`), et aucune demande ne
 * les portait auparavant.
 */
export function useHousingRequestsApi() {
  const api = useApi()

  async function fetchMine() {
    return api.get<HousingRequestSummary[]>('/housing-requests/my')
  }

  async function create(payload: CreateHousingRequestPayload) {
    return api.post<HousingRequestSummary>('/housing-requests', payload)
  }

  /** Réservé à l'auteur — 403 sinon, mappé par apiErrors comme le reste. */
  async function fetchResponses(id: string) {
    return api.get<HousingRequestResponse[]>(`/housing-requests/${id}/responses`)
  }

  async function close(id: string) {
    return api.patch<HousingRequestSummary>(`/housing-requests/${id}/close`)
  }

  /** Vitrine publique (IP5) — aucune authentification requise, mais utile côté propriétaire pour parcourir avant de répondre. */
  async function fetchOpen(filters: OpenHousingRequestsFilters = {}) {
    return api.get<PaginatedResult<HousingRequestOpenItem>>('/housing-requests/open', { ...filters })
  }

  /** Propose une unité déjà possédée par le propriétaire connecté — 403 si l'unité ne lui appartient pas, 400 si déjà proposée ou demande fermée. */
  async function respond(id: string, unitId: string, message?: string) {
    return api.post<HousingRequestRespondResult>(`/housing-requests/${id}/respond`, { unit_id: unitId, ...(message ? { message } : {}) })
  }

  /** Propositions envoyées par le propriétaire (ou l'agent) connecté, toutes demandes confondues (#34). */
  async function fetchMyResponses() {
    return api.get<MyHousingRequestResponse[]>('/housing-requests/responses/mine')
  }

  return { fetchMine, create, fetchResponses, close, fetchOpen, respond, fetchMyResponses }
}
