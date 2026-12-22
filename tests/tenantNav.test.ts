import { describe, expect, it } from 'vitest'
import { groupBadge, TENANT_GROUPS, tenantGroupOf } from '../app/utils/tenantNav'

describe('TENANT_GROUPS', () => {
  it('regroupe les 14 rubriques en 5 pages, sans doublon', () => {
    expect(TENANT_GROUPS).toHaveLength(5)
    const keys = TENANT_GROUPS.flatMap(g => g.items.map(i => i.key))
    expect(keys).toHaveLength(14)
    expect(new Set(keys).size).toBe(14)
  })
  it('«\u00a0Mes démarches\u00a0» s\'ouvre sur la vue d\'ensemble', () => {
    expect(tenantGroupOf('demarches')?.items[0]?.key).toBe('demarches')
  })
  it('«\u00a0Mes démarches\u00a0» n\'a pas d\'onglets : les autres pages sont des détails', () => {
    expect(tenantGroupOf('demarches')?.items.filter(i => !i.detail).map(i => i.key)).toEqual(['demarches'])
  })
  it('retrouve le groupe d\'une rubrique', () => {
    expect(tenantGroupOf('dash')?.key).toBe('accueil')
    expect(tenantGroupOf('visites')?.key).toBe('demarches')
    expect(tenantGroupOf('wallet')?.key).toBe('compte')
    expect(tenantGroupOf('inconnue')).toBeUndefined()
  })
})

describe('groupBadge', () => {
  const demarches = tenantGroupOf('demarches')!
  it('additionne les compteurs des rubriques', () => {
    const counts: Record<string, string> = { reservations: '2', visites: '1', candidatures: '3' }
    expect(groupBadge(demarches, k => counts[k] ?? '')).toBe('6')
  })
  it('vide quand rien à signaler, «\u00a099+\u00a0» au-delà', () => {
    expect(groupBadge(demarches, () => '')).toBe('')
    expect(groupBadge(demarches, () => '99+')).toBe('99+')
  })
})
