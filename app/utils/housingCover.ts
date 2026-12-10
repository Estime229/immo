import type { PropertySearchResult } from '~/types/property'
import { displayName } from '~/utils/displayName'

/**
 * Photo et lieu d'un logement loué ou réservé (audit Airbnb, D5). Les baux et
 * les réservations ne renvoient que `{ id, name }` du bien et du logement : la
 * carte du tableau de bord les complète avec la fiche publique du bien
 * (`GET /property/:id`), comme sur la recherche.
 */
export interface HousingCover {
  photoUrl: string | null
  /** « Résidence Lumière » — vide si le bien n'a pas de nom. */
  propertyName: string
  /** « Cadjèhoun, Cotonou » — vide si ni quartier ni ville. */
  place: string
}

type Media = { url: string; type?: string; is_primary?: boolean; rank?: number }

/** Première image, la principale d'abord puis par rang ; null s'il n'y en a pas. */
export function firstPhoto(media: Media[] | null | undefined): string | null {
  const images = (media ?? []).filter(m => m.url && (m.type ?? 'image') === 'image')
  if (!images.length) return null
  const sorted = [...images].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary) || (a.rank ?? 0) - (b.rank ?? 0))
  return sorted[0]!.url
}

/**
 * La photo du logement lui-même d'abord : c'est celle que le locataire
 * reconnaît. Sinon celle du bien (façade, cour).
 */
export function housingCover(
  p: Pick<PropertySearchResult, 'name' | 'media' | 'units' | 'city' | 'neighborhood'>,
  unitId?: string | null
): HousingCover {
  const unit = unitId ? p.units?.find(u => u.id === unitId) : undefined
  return {
    photoUrl: firstPhoto(unit?.unit_media) ?? firstPhoto(p.media),
    propertyName: p.name ? displayName(p.name) : '',
    place: [p.neighborhood?.name, p.city?.name].filter((n): n is string => !!n).map(displayName).join(', ')
  }
}

/**
 * Deuxième ligne de la carte : « Résidence Lumière · Cadjèhoun, Cotonou ».
 * Le nom du bien n'est pas répété s'il figure déjà dans le titre du logement.
 */
export function housingPlaceLine(title: string, cover: Pick<HousingCover, 'propertyName' | 'place'> | null | undefined, fallbackName?: string | null): string {
  const name = cover?.propertyName || (fallbackName ? displayName(fallbackName) : '')
  const showName = name && !title.toLowerCase().includes(name.toLowerCase())
  return [showName ? name : '', cover?.place ?? ''].filter(Boolean).join(' · ')
}
