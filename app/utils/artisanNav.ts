/**
 * Navigation de l'espace artisan : 5 pages, comme l'espace locataire (voir utils/tenantNav.ts). Les
 * routes ne changent pas : un groupe est une entrée de menu, ses rubriques deviennent des onglets.
 * Logique pure, testée dans tests/artisanNav.test.ts.
 */
export interface ArtisanGroupItem {
  /** Clé de la rubrique dans ARTISAN_NAV_ITEMS (composables/useArtisanSpace.ts). */
  key: string
  label: string
}

export interface ArtisanGroup {
  key: 'accueil' | 'interventions' | 'argent' | 'messages' | 'compte'
  label: string
  items: ArtisanGroupItem[]
}

export const ARTISAN_GROUPS: ArtisanGroup[] = [
  { key: 'accueil', label: 'Accueil', items: [{ key: 'apercu', label: 'Accueil' }] },
  {
    key: 'interventions',
    label: 'Interventions',
    items: [
      { key: 'missions', label: 'Mes interventions' },
      { key: 'partenaires', label: 'Partenaires' }
    ]
  },
  { key: 'argent', label: 'Argent', items: [{ key: 'facturation', label: 'Argent' }] },
  { key: 'messages', label: 'Messages', items: [{ key: 'messages', label: 'Messages' }] },
  {
    key: 'compte',
    label: 'Compte',
    items: [
      { key: 'profil', label: 'Profil' },
      { key: 'historique', label: 'Avis' },
      { key: 'guide', label: 'Aide' }
    ]
  }
]

/** Groupe qui contient une rubrique ; `undefined` pour une clé inconnue. */
export function artisanGroupOf(itemKey: string): ArtisanGroup | undefined {
  return ARTISAN_GROUPS.find(g => g.items.some(i => i.key === itemKey))
}
