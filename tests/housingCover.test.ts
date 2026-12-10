import { describe, expect, it } from 'vitest'
import { firstPhoto, housingCover, housingPlaceLine } from '~/utils/housingCover'

const property = {
  name: 'RÉSIDENCE LUMIÈRE',
  media: [
    { id: 'm2', url: '/b.jpg', type: 'image', rank: 2 },
    { id: 'm1', url: '/a.jpg', type: 'image', rank: 1, is_primary: true }
  ],
  units: [
    { id: 'u1', unit_media: [{ id: 'x', unit_id: 'u1', url: '/u1.jpg', type: 'image', rank: 0, is_primary: true, description: null, created_at: '', deleted_at: null }] },
    { id: 'u2', unit_media: [] }
  ],
  city: { id: 'c', name: 'Cotonou' },
  neighborhood: { id: 'n', name: 'CADJÈHOUN' }
} as unknown as Parameters<typeof housingCover>[0]

describe('firstPhoto', () => {
  it('prend la photo principale, puis le rang', () => {
    expect(firstPhoto([{ url: '/b.jpg', rank: 2 }, { url: '/c.jpg', rank: 1 }])).toBe('/c.jpg')
    expect(firstPhoto([{ url: '/b.jpg', rank: 1 }, { url: '/a.jpg', rank: 5, is_primary: true }])).toBe('/a.jpg')
  })
  it('ignore les vidéos et renvoie null sans image', () => {
    expect(firstPhoto([{ url: '/v.mp4', type: 'video' }])).toBeNull()
    expect(firstPhoto([])).toBeNull()
    expect(firstPhoto(undefined)).toBeNull()
  })
})

describe('housingCover', () => {
  it('montre la photo du logement avant celle du bien', () => {
    expect(housingCover(property, 'u1').photoUrl).toBe('/u1.jpg')
  })
  it('revient à la photo du bien si le logement n’en a pas ou est inconnu', () => {
    expect(housingCover(property, 'u2').photoUrl).toBe('/a.jpg')
    expect(housingCover(property, 'absent').photoUrl).toBe('/a.jpg')
    expect(housingCover(property).photoUrl).toBe('/a.jpg')
  })
  it('remet en casse lisible le nom du bien et le lieu', () => {
    const c = housingCover(property, 'u1')
    expect(c.propertyName).toBe('Résidence Lumière')
    expect(c.place).toBe('Cadjèhoun, Cotonou')
  })
  it('renvoie null sans aucune photo, et un lieu vide sans quartier ni ville', () => {
    const bare = { name: '', media: [], units: [] } as unknown as Parameters<typeof housingCover>[0]
    expect(housingCover(bare)).toEqual({ photoUrl: null, propertyName: '', place: '' })
  })
})

describe('housingPlaceLine', () => {
  it('joint le nom du bien et le lieu', () => {
    expect(housingPlaceLine('Appartement 2 pièces', { propertyName: 'Résidence Lumière', place: 'Cadjèhoun, Cotonou' }))
      .toBe('Résidence Lumière · Cadjèhoun, Cotonou')
  })
  it('ne répète pas le nom du bien déjà dans le titre', () => {
    expect(housingPlaceLine('Studio — Résidence Lumière', { propertyName: 'Résidence Lumière', place: 'Cotonou' })).toBe('Cotonou')
  })
  it('se rabat sur le nom donné par le bail tant que la fiche n’est pas chargée', () => {
    expect(housingPlaceLine('Appartement F3', undefined, 'RÉSIDENCE ÉTOILE')).toBe('Résidence Étoile')
    expect(housingPlaceLine('Appartement F3', null)).toBe('')
  })
})
