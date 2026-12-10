import type { PropertySearchResult } from '~/types/property'
import { housingCover, type HousingCover } from '~/utils/housingCover'

/**
 * Fiches publiques des biens loués ou réservés, pour illustrer les cartes
 * « Mes logements » (audit Airbnb, D5). Une fiche par bien, gardée pour la
 * session : revenir sur le tableau de bord ne relance pas les appels.
 *
 * `cover()` renvoie `undefined` pendant le chargement (la carte garde un fond
 * neutre, sans icône qui clignote) et `null` si la fiche n'est pas lisible
 * (bien retiré ou suspendu) : la carte affiche alors une icône.
 */
export function useHousingCovers() {
  const api = usePropertySearchApi()
  const properties = useState<Record<string, PropertySearchResult | null | 'loading'>>('housing-cover-properties', () => ({}))

  function load(propertyIds: (string | null | undefined)[]) {
    if (import.meta.server) return
    const missing = [...new Set(propertyIds.filter((id): id is string => !!id))].filter(id => !(id in properties.value))
    if (!missing.length) return
    properties.value = { ...properties.value, ...Object.fromEntries(missing.map(id => [id, 'loading' as const])) }
    for (const id of missing) {
      api.fetchById(id)
        .then(p => { properties.value = { ...properties.value, [id]: p } })
        .catch(() => { properties.value = { ...properties.value, [id]: null } })
    }
  }

  function cover(propertyId: string | null | undefined, unitId?: string | null): HousingCover | null | undefined {
    if (!propertyId) return null
    const p = properties.value[propertyId]
    if (p === undefined || p === 'loading') return undefined
    return p ? housingCover(p, unitId) : null
  }

  return { load, cover }
}
