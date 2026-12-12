import type { UnitPricing } from '~/types/property'

export interface RentalMode {
  /** Prix par nuit si un tarif journalier actif existe, sinon `null`. */
  nightly: number | null
  /** Loyer mensuel si l'unité se loue au mois, sinon `null`. */
  monthly: number | null
}

const LONG_TERM = ['monthly', 'quarterly', 'semi_annual', 'annual']

/**
 * Classement à partir de la grille tarifaire (`GET /units/:id/pricing`), pour les
 * listes qui ne viennent pas de la recherche (favoris) ou une API qui ne renvoie
 * pas `nightly_price` / `monthly_price` — même règle que l'API (#13). Une unité
 * sans aucune grille se loue au mois à son prix de base (le loyer du bail) ; une
 * unité qui n'a qu'un tarif journalier actif ne se loue qu'à la nuit — son prix
 * de base n'a alors pas de sens pour un visiteur.
 */
export function classifyRental(pricing: UnitPricing[], basePrice: number): RentalMode {
  const active = pricing.filter(p => p.is_available)
  const daily = active.find(p => p.billing_frequency === 'daily')
  const monthlyRow = active.find(p => p.billing_frequency === 'monthly')
  const hasLongTerm = active.some(p => LONG_TERM.includes(p.billing_frequency))

  const nightly = daily ? Number(daily.price) : null
  let monthly: number | null = null
  if (monthlyRow) monthly = Number(monthlyRow.price)
  else if (hasLongTerm || !daily) monthly = basePrice > 0 ? basePrice : null
  return { nightly, monthly }
}

export type RentalKey = 'nuit' | 'mois'
export const RENTAL_SUFFIX: Record<RentalKey, string> = { nuit: '/ nuit', mois: '/ mois' }

/** Prix et unité à afficher sur une carte hors filtre : le loyer mensuel s'il existe, sinon le prix à la nuit — jamais le prix de base d'une unité qui ne se loue qu'à la nuit. */
export function displayPrice(mode: RentalMode | undefined, basePrice: number): { price: number; suffix: string | undefined } {
  if (!mode) return { price: basePrice, suffix: undefined }
  if (mode.monthly !== null) return { price: mode.monthly, suffix: RENTAL_SUFFIX.mois }
  if (mode.nightly !== null) return { price: mode.nightly, suffix: RENTAL_SUFFIX.nuit }
  return { price: basePrice, suffix: undefined }
}

/**
 * Prix d'une unité dans le mode recherché (« À la nuit » / « Au mois »). `null` si
 * elle ne se loue pas dans ce mode ou n'est pas encore classée : la carte n'est
 * alors pas affichée, plutôt qu'avec le prix d'un autre mode. Le filtre lui-même
 * est fait par l'API (`rental_mode`, #13) ; ceci n'est qu'un filet.
 */
export function priceInMode(mode: RentalMode | null | undefined, key: RentalKey): number | null {
  if (!mode) return null
  return key === 'nuit' ? mode.nightly : mode.monthly
}

/** Exécute `fn` sur chaque élément avec au plus `limit` appels simultanés — évite d'envoyer 40 requêtes d'un coup au backend. */
export async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i]!)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/**
 * Mode de location d'une carte déjà classée par l'API (`nightly_price` / `monthly_price`,
 * même règle que `classifyRental`). `null` si l'API ne les renvoie pas : l'appelant lit alors
 * la grille tarifaire unité par unité.
 */
export function modeFromCard(c: { nightlyPrice?: number | null; monthlyPrice?: number | null }): RentalMode | null {
  if (c.nightlyPrice === undefined || c.monthlyPrice === undefined) return null
  return { nightly: c.nightlyPrice, monthly: c.monthlyPrice }
}
