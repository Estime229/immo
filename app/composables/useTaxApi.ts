import type { TaxDocumentKind, TaxDossier, TaxEntryInput, TaxItem, TaxItemPatch, TaxProfile } from '~/types/tax'

/** Dossier fiscal du propriétaire (impôt sur les loyers et taxe foncière). L'API estime et rappelle, elle ne déclare ni ne paie rien. */
export function useTaxApi() {
  const api = useApi()

  return {
    fetchDossier: (year: number) => api.get<TaxDossier>('/finance/tax/dossier', { year }),
    fetchProfile: () => api.get<TaxProfile>('/finance/tax/profile'),
    updateProfile: (body: Partial<TaxProfile>) => api.patch<TaxProfile>('/finance/tax/profile', body),
    /** L'API attend `property_id` ou `unit_id`, jamais les deux. Renvoie l'identifiant du réglage, demandé pour un avis reçu. */
    updateItem: (item: Pick<TaxItem, 'kind' | 'id'>, patch: TaxItemPatch) =>
      api.patch<{ id: string }>('/finance/tax/items', { [item.kind === 'unit' ? 'unit_id' : 'property_id']: item.id, ...patch }),
    setTenantWithholding: (tenantId: string, withholds: boolean) => api.patch(`/finance/tax/tenants/${tenantId}`, { withholds }),
    createEntry: (year: number, body: TaxEntryInput) => api.post('/finance/tax/entries', { year, ...body }),
    updateEntry: (id: string, body: Partial<TaxEntryInput>) => api.patch(`/finance/tax/entries/${id}`, body),
    deleteEntry: (id: string) => api.delete(`/finance/tax/entries/${id}`),
    markDeadline: (code: string, body: { year: number; done: boolean; done_on?: string }) => api.patch(`/finance/tax/deadlines/${code}`, body),
    documentUrl: (kind: TaxDocumentKind, year: number) => `/finance/tax/documents/${kind}?year=${year}`
  }
}
