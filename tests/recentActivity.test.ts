import { describe, expect, it } from 'vitest'
import { lastSearchFromQuery, parseRecent, pushRecentListing, recentCities, recentListingLink, recentStorageKey, RECENT_MAX, suggestedCities, type RecentListing } from '../app/utils/recentActivity'

const NOW = new Date('2026-12-10T12:00:00')
const DAY = 86400000

function listing(o: Partial<RecentListing> = {}): RecentListing {
  return { propertyId: 'p1', unitId: 'u1', title: 'Studio B', place: 'Fidjrossè, Cotonou', city: 'Cotonou', photoUrl: '/a.jpg', price: 60000, mode: 'mois', at: NOW.getTime(), ...o }
}

describe('recentStorageKey', () => {
  it('sépare les comptes sur un même appareil', () => {
    expect(recentStorageKey('u-1')).not.toBe(recentStorageKey('u-2'))
  })
})

describe('pushRecentListing', () => {
  it('met le logement ouvert en tête, sans doublon', () => {
    const list = [listing({ unitId: 'u1' }), listing({ unitId: 'u2' })]
    const next = pushRecentListing(list, listing({ unitId: 'u2', at: NOW.getTime() + 1 }))
    expect(next.map(l => l.unitId)).toEqual(['u2', 'u1'])
  })
  it(`garde les ${RECENT_MAX} plus récents`, () => {
    let list: RecentListing[] = []
    for (let i = 0; i < RECENT_MAX + 3; i++) list = pushRecentListing(list, listing({ unitId: `u${i}` }))
    expect(list).toHaveLength(RECENT_MAX)
    expect(list[0]!.unitId).toBe(`u${RECENT_MAX + 2}`)
  })
})

describe('parseRecent', () => {
  it('relit ce qui a été écrit', () => {
    const raw = JSON.stringify({ listings: [listing()], search: { path: '/recherche?city=Cotonou', title: 'Cotonou', subtitle: '', city: 'Cotonou', at: NOW.getTime() } })
    const data = parseRecent(raw, NOW)
    expect(data.listings).toHaveLength(1)
    expect(data.search?.title).toBe('Cotonou')
  })
  it('ignore un contenu illisible ou mal formé', () => {
    expect(parseRecent('pas du json', NOW)).toEqual({ listings: [], search: null })
    expect(parseRecent(null, NOW)).toEqual({ listings: [], search: null })
    const raw = JSON.stringify({ listings: [{ propertyId: 'p1' }, listing()], search: { path: 'https://ailleurs.example', title: 'x', at: NOW.getTime() } })
    const data = parseRecent(raw, NOW)
    expect(data.listings).toHaveLength(1)
    expect(data.search).toBeNull()
  })
  it('oublie ce qui date de plus de 30 jours', () => {
    const raw = JSON.stringify({ listings: [listing({ at: NOW.getTime() - 31 * DAY }), listing({ unitId: 'u2', at: NOW.getTime() - 2 * DAY })], search: null })
    expect(parseRecent(raw, NOW).listings.map(l => l.unitId)).toEqual(['u2'])
  })
  it('remet à null un prix ou un mode inattendu', () => {
    const raw = JSON.stringify({ listings: [listing({ price: -5, mode: 'semaine' as never, photoUrl: 42 as never })] })
    const l = parseRecent(raw, NOW).listings[0]!
    expect(l.price).toBeNull()
    expect(l.mode).toBeNull()
    expect(l.photoUrl).toBeNull()
  })
})

describe('lastSearchFromQuery', () => {
  it('résume la recherche en mots simples', () => {
    const s = lastSearchFromQuery({ city: 'COTONOU', mode: 'mois', budget: '100000' }, NOW)!
    expect(s.title).toBe('Cotonou')
    expect(s.subtitle).toBe("Location · au mois · jusqu'à 100 000 F")
    expect(s.path).toBe('/recherche?city=COTONOU&budget=100000&mode=mois')
    expect(s.city).toBe('COTONOU')
  })
  it('signale les autres filtres sans les détailler', () => {
    const s = lastSearchFromQuery({ unit_type_id: 'abc', mode: 'nuit' }, NOW)!
    expect(s.title).toBe('Tous les logements')
    expect(s.subtitle).toBe('Séjour · à la nuit · avec vos filtres')
  })
  it("ne garde pas une recherche sans critère (tri et vue n'en sont pas)", () => {
    expect(lastSearchFromQuery({}, NOW)).toBeNull()
    expect(lastSearchFromQuery({ view: 'carte', sort: 'price_asc' }, NOW)).toBeNull()
  })
  it('ne garde pas la vue carte dans le lien de reprise', () => {
    expect(lastSearchFromQuery({ city: 'Cotonou', view: 'carte' }, NOW)!.path).toBe('/recherche?city=Cotonou')
  })
})

describe('recentListingLink', () => {
  it('rouvre le même logement dans le même mode', () => {
    expect(recentListingLink(listing({ mode: 'nuit' }))).toEqual({ path: '/biens/p1', query: { unit: 'u1', mode: 'nuit' } })
    expect(recentListingLink(listing({ mode: null }))).toEqual({ path: '/biens/p1', query: { unit: 'u1' } })
  })
})

describe('recentCities', () => {
  it('donne les villes de la plus récente à la plus ancienne, sans doublon', () => {
    const data = {
      listings: [listing({ city: 'Abomey-Calavi', at: NOW.getTime() - DAY }), listing({ city: 'cotonou', at: NOW.getTime() - 3 * DAY })],
      search: { path: '/recherche?city=Cotonou', title: 'Cotonou', subtitle: '', city: 'Cotonou', at: NOW.getTime() }
    }
    expect(recentCities(data)).toEqual(['Cotonou', 'Abomey-Calavi'])
  })
})

describe('suggestedCities', () => {
  const ref = [{ name: 'Ouidah' }, { name: 'Abomey-Calavi' }, { name: 'Parakou' }, { name: 'Cotonou' }, { name: 'Porto-Novo' }, { name: 'Dassa-Zoumè' }]

  it('propose les grandes villes dans leur ordre de demande', () => {
    expect(suggestedCities(ref, [])).toEqual(['Cotonou', 'Abomey-Calavi', 'Porto-Novo', 'Parakou'])
  })
  it('met d\'abord les villes de l\'activité récente, sous leur nom du référentiel', () => {
    expect(suggestedCities(ref, ['ouidah', 'COTONOU'])).toEqual(['Ouidah', 'Cotonou', 'Abomey-Calavi', 'Porto-Novo'])
  })
  it('ignore une ville récente absente du référentiel', () => {
    expect(suggestedCities(ref, ['Lomé'], 2)).toEqual(['Cotonou', 'Abomey-Calavi'])
  })
  it('ne propose rien sans référentiel', () => {
    expect(suggestedCities([], ['Cotonou'])).toEqual([])
  })
})
