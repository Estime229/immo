import { describe, expect, it } from 'vitest'
import { accountLinks, canPublish } from '../app/utils/accountMenu'

describe('accountLinks', () => {
  it('locataire : favoris, démarches, messages, profil', () => {
    expect(accountLinks('tenant').map(l => l.key)).toEqual(['favoris', 'demarches', 'messages', 'profil'])
  })
  it('les rôles pro partagent le même bloc, vers /pro', () => {
    for (const r of ['landlord', 'agent', 'agency'] as const) {
      const links = accountLinks(r)
      expect(links.map(l => l.key)).toEqual(['favoris', 'reservations', 'messages', 'profil'])
      expect(links.filter(l => l.key !== 'favoris').every(l => l.to.startsWith('/pro/'))).toBe(true)
    }
  })
  it('artisan : pas de favoris, ses propres pages', () => {
    expect(accountLinks('artisan').map(l => l.to)).toEqual(['/artisan/missions', '/artisan/messages', '/artisan/profil'])
  })
  it('admin : aucun raccourci', () => {
    expect(accountLinks('admin')).toEqual([])
  })
})

describe('canPublish', () => {
  it('seuls les rôles pro publient', () => {
    expect(canPublish('landlord')).toBe(true)
    expect(canPublish('tenant')).toBe(false)
    expect(canPublish(undefined)).toBe(false)
  })
})
