/**
 * « Reprendre où vous en étiez » sur l'accueil (audit Airbnb F7) : les derniers logements ouverts et
 * la dernière recherche d'un utilisateur connecté. Gardés sur l'appareil seulement (localStorage),
 * sous une clé propre à chaque compte : sur un téléphone partagé, un autre compte ne les voit pas.
 * Logique pure, testée dans tests/recentActivity.test.ts.
 */
import { displayName } from '~/utils/displayName'
import { normalizeCity, rankCities } from '~/utils/geo'
import { digitsOnly, filtersFromQuery, filtersToQuery, searchPath } from '~/utils/searchPill'

export interface RecentListing {
  propertyId: string
  unitId: string
  title: string
  /** « Fidjrossè, Cotonou » : quartier et ville, jamais l'adresse. */
  place: string
  /** Nom brut de la ville, pour remonter ses annonces sur l'accueil. */
  city: string
  photoUrl: string | null
  /** Prix lu sur la grille au moment de la visite ; `null` s'il n'était pas encore chargé. */
  price: number | null
  mode: 'nuit' | 'mois' | null
  /** Horodatage (ms) de la dernière ouverture. */
  at: number
}

export interface LastSearch {
  path: string
  title: string
  subtitle: string
  city: string
  at: number
}

export interface RecentActivity {
  listings: RecentListing[]
  search: LastSearch | null
}

export const EMPTY_RECENT: RecentActivity = { listings: [], search: null }
export const RECENT_MAX = 8
/** Au-delà, une visite n'aide plus à reprendre : elle est oubliée. */
export const RECENT_MAX_AGE_DAYS = 30

export function recentStorageKey(userId: string): string {
  return `ekaaro:recent:${userId}`
}

/** Place le logement en tête (une seule entrée par logement) et garde les `max` plus récents. */
export function pushRecentListing(list: readonly RecentListing[], item: RecentListing, max = RECENT_MAX): RecentListing[] {
  const rest = list.filter(l => !(l.propertyId === item.propertyId && l.unitId === item.unitId))
  return [item, ...rest].slice(0, max)
}

function isListing(x: unknown): x is RecentListing {
  const l = x as RecentListing
  return !!l && typeof l === 'object'
    && typeof l.propertyId === 'string' && !!l.propertyId
    && typeof l.unitId === 'string' && !!l.unitId
    && typeof l.title === 'string'
    && typeof l.at === 'number'
}

function isSearch(x: unknown): x is LastSearch {
  const s = x as LastSearch
  return !!s && typeof s === 'object' && typeof s.path === 'string' && s.path.startsWith('/recherche') && typeof s.title === 'string' && typeof s.at === 'number'
}

/**
 * Relit le stockage sans jamais faire confiance à son contenu (modifiable à la main, ancienne
 * version) : une entrée mal formée ou trop ancienne est ignorée.
 */
export function parseRecent(raw: string | null, now: Date, maxAgeDays = RECENT_MAX_AGE_DAYS): RecentActivity {
  if (!raw) return { ...EMPTY_RECENT, listings: [] }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ...EMPTY_RECENT, listings: [] }
  }
  const limit = now.getTime() - maxAgeDays * 86400000
  const d = (data ?? {}) as Partial<RecentActivity>
  const listings = (Array.isArray(d.listings) ? d.listings : [])
    .filter(isListing)
    .filter(l => l.at >= limit)
    .map(l => ({
      ...l,
      place: typeof l.place === 'string' ? l.place : '',
      city: typeof l.city === 'string' ? l.city : '',
      photoUrl: typeof l.photoUrl === 'string' ? l.photoUrl : null,
      price: typeof l.price === 'number' && l.price > 0 ? l.price : null,
      mode: l.mode === 'nuit' || l.mode === 'mois' ? l.mode : null
    }))
    .slice(0, RECENT_MAX)
  const search = isSearch(d.search) && d.search.at >= limit
    ? { ...d.search, subtitle: typeof d.search.subtitle === 'string' ? d.search.subtitle : '', city: typeof d.search.city === 'string' ? d.search.city : '' }
    : null
  return { listings, search }
}

const MODE_LABEL = { nuit: 'Séjour · à la nuit', mois: 'Location · au mois' } as const

/**
 * Dernière recherche telle qu'on la relance depuis l'accueil, avec un résumé lisible
 * (« Cotonou », « Location · au mois · jusqu'à 100 000 F »). `null` pour une recherche sans
 * aucun critère : rien à reprendre.
 */
export function lastSearchFromQuery(query: Record<string, string | null | undefined | (string | null)[]>, now: Date): LastSearch | null {
  const f = filtersFromQuery(query)
  const clean = filtersToQuery({ ...f, view: 'liste', sort: 'newest' })
  if (!Object.keys(clean).length) return null
  const title = [displayName(f.city), f.q].filter(Boolean).join(' · ') || 'Tous les logements'
  const budget = digitsOnly(f.budget)
  const others = f.neighborhood || f.bedrooms || f.water || f.meter || f.unitType
  const subtitle = [
    f.mode !== 'tous' ? MODE_LABEL[f.mode] : '',
    budget ? `jusqu'à ${budget.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F` : '',
    others ? 'avec vos filtres' : ''
  ].filter(Boolean).join(' · ')
  return { path: searchPath(filtersToQuery({ ...f, view: 'liste' })), title, subtitle, city: f.city, at: now.getTime() }
}

/** Lien de reprise d'un logement vu : même logement, même mode (nuit / mois) qu'à la visite. */
export function recentListingLink(l: RecentListing): { path: string; query: Record<string, string> } {
  const query: Record<string, string> = { unit: l.unitId }
  if (l.mode) query.mode = l.mode
  return { path: `/biens/${l.propertyId}`, query }
}

/**
 * Villes de l'activité récente, la plus récente d'abord, sans doublon (casse et accents ignorés) :
 * l'accueil remonte leurs annonces en premier.
 */
export function recentCities(data: RecentActivity): string[] {
  const events = [
    ...(data.search?.city ? [{ city: data.search.city, at: data.search.at }] : []),
    ...data.listings.filter(l => l.city).map(l => ({ city: l.city, at: l.at }))
  ].sort((a, b) => b.at - a.at)
  const seen = new Set<string>()
  const out: string[] = []
  for (const e of events) {
    const k = normalizeCity(e.city)
    if (k && !seen.has(k)) {
      seen.add(k)
      out.push(e.city)
    }
  }
  return out
}

/**
 * Villes proposées sous un écran vide (audit Airbnb, D6) : celles de l'activité récente d'abord,
 * puis les grandes villes. Seules les villes du référentiel sont gardées, sous leur nom officiel :
 * le lien de recherche filtre sur ce nom exact. Sans référentiel chargé, rien n'est proposé.
 */
export function suggestedCities(refCities: { name: string }[], recent: string[], max = 4): string[] {
  const byKey = new Map(refCities.map(c => [normalizeCity(c.name), c.name]))
  const out: string[] = []
  const add = (name: string | undefined) => {
    if (name && !out.includes(name) && out.length < max) out.push(name)
  }
  for (const r of recent) add(byKey.get(normalizeCity(r)))
  for (const c of rankCities(refCities, [])) add(c.name)
  return out
}
