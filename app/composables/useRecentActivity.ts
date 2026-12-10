import { EMPTY_RECENT, lastSearchFromQuery, parseRecent, pushRecentListing, recentStorageKey, type RecentActivity, type RecentListing } from '~/utils/recentActivity'

/**
 * Activité récente de l'utilisateur connecté (audit Airbnb F7) : derniers logements ouverts et
 * dernière recherche, pour « Reprendre où vous en étiez » sur l'accueil. Rien n'est gardé pour un
 * visiteur non connecté, ni envoyé au serveur : le stockage reste sur l'appareil, sous une clé par
 * compte. Navigation privée ou stockage bloqué : rien n'est gardé, sans erreur.
 */
export function useRecentActivity() {
  const user = useAuthUser()
  const data = useState<RecentActivity>('recentActivity', () => ({ ...EMPTY_RECENT, listings: [] }))
  /** Clé déjà lue : un changement de compte sur l'appareil relit le bon stockage. */
  const loadedKey = useState<string | null>('recentActivityKey', () => null)

  function key() {
    return user.value?.id ? recentStorageKey(user.value.id) : null
  }

  function load() {
    if (!import.meta.client) return
    const k = key()
    if (!k) {
      data.value = { ...EMPTY_RECENT, listings: [] }
      loadedKey.value = null
      return
    }
    if (loadedKey.value === k) return
    try {
      data.value = parseRecent(localStorage.getItem(k), new Date())
    } catch {
      data.value = { ...EMPTY_RECENT, listings: [] }
    }
    loadedKey.value = k
  }

  function persist(k: string) {
    try {
      localStorage.setItem(k, JSON.stringify(data.value))
    } catch {
      // Stockage plein ou bloqué : l'accueil n'aura simplement rien à reprendre.
    }
  }

  function recordListing(item: Omit<RecentListing, 'at'>) {
    if (!import.meta.client) return
    load()
    const k = key()
    if (!k) return
    data.value = { ...data.value, listings: pushRecentListing(data.value.listings, { ...item, at: Date.now() }) }
    persist(k)
  }

  function recordSearch(query: Record<string, string>) {
    if (!import.meta.client) return
    load()
    const k = key()
    if (!k) return
    const search = lastSearchFromQuery(query, new Date())
    if (!search) return
    data.value = { ...data.value, search }
    persist(k)
  }

  function clear() {
    const k = key()
    data.value = { ...EMPTY_RECENT, listings: [] }
    if (!k) return
    try {
      localStorage.removeItem(k)
    } catch {
      // Rien à effacer si le stockage est bloqué.
    }
  }

  return { data, load, recordListing, recordSearch, clear }
}
