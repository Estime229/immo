import type { FileUploadResult, SignalPriority, SignalSummary, SignalType, UpdateSignalPayload } from '~/types/tenant'

export interface CreateSignalPayload {
  unit_id: string
  signal_type: SignalType
  title: string
  description: string
  priority?: SignalPriority
  lease_id?: string
  attachments?: string[]
}

/** Signalements — voir 12-INTEGRATION-LOCATAIRE.md, IL6. */
export function useSignalsApi() {
  const api = useApi()
  const config = useRuntimeConfig()

  /**
   * `as` sépare les deux côtés (#89) : sans lui, un compte propriétaire et locataire reçoit ses
   * propres signalements mêlés à ceux de ses biens.
   */
  async function list(filters: { signal_type?: string; status?: string; as?: 'author' | 'landlord' } = {}) {
    return api.get<SignalSummary[]>('/signals', filters)
  }

  async function get(id: string) {
    return api.get<SignalSummary>(`/signals/${id}`)
  }

  /** `unit_id` doit être un logement réellement lié au locataire (bail actif) — pas de recherche libre dans ce lot. */
  async function create(payload: CreateSignalPayload) {
    return api.post<SignalSummary>('/signals', payload)
  }

  /** multipart/form-data — même motif que le dépôt KYC (Lot 3) : le relais transmet le corps brut, boundary compris. */
  async function uploadFile(file: File, type: 'image' | 'document' = 'image') {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', type)
    return api.post<FileUploadResult>('/files', formData)
  }

  /**
   * Ajout de photos après coup (Lot 55) : URLs déjà déposées via POST /files,
   * en JSON `{ attachments: [...] }`. Un envoi multipart répond 201 sans rien
   * ajouter (vérifié en live, #90).
   */
  async function addAttachments(id: string, urls: string[]) {
    return api.post<SignalSummary>(`/signals/${id}/attachments`, { attachments: urls })
  }

  /** Ni la liste ni le détail ne renvoient les URLs des pièces jointes — seul ce point d'accès protégé, par index, les sert. */
  function attachmentDownloadUrl(signalId: string, index: number) {
    return `${config.public.apiProxyBase}/signals/${signalId}/attachments/${index}/download`
  }

  /** Traitement côté propriétaire — changer le statut/priorité, assigner un artisan (nom libre), noter la résolution. 400 si la transition de statut est invalide, mappé génériquement. */
  async function update(id: string, payload: UpdateSignalPayload) {
    return api.patch<SignalSummary>(`/signals/${id}`, payload)
  }

  return { list, get, create, uploadFile, addAttachments, attachmentDownloadUrl, update }
}
