import { describe, expect, it } from 'vitest'
import { ARTISAN_GROUPS, artisanGroupOf } from '../app/utils/artisanNav'
import { ARTISAN_NAV_ITEMS } from '../app/composables/useArtisanSpace'

describe('ARTISAN_GROUPS', () => {
  it('regroupe toutes les rubriques en 5 pages, sans doublon ni oubli', () => {
    expect(ARTISAN_GROUPS).toHaveLength(5)
    const keys = ARTISAN_GROUPS.flatMap(g => g.items.map(i => i.key))
    expect(new Set(keys).size).toBe(keys.length)
    expect([...keys].sort()).toEqual(ARTISAN_NAV_ITEMS.map(n => n.key).sort())
  })
  it('retrouve le groupe d\'une rubrique', () => {
    expect(artisanGroupOf('missions')?.key).toBe('interventions')
    expect(artisanGroupOf('facturation')?.key).toBe('argent')
    expect(artisanGroupOf('historique')?.key).toBe('compte')
    expect(artisanGroupOf('inconnue')).toBeUndefined()
  })
})
