/**
 * Navigation de l'espace artisan : les 9 rubriques regroupées en 5 pages, comme les espaces
 * locataire et pro (voir utils/tenantNav.ts). Les routes ne changent pas : un groupe est une
 * entrée de menu, ses rubriques deviennent des onglets en haut de la page.
 * Logique pure, testée dans tests/artisanNav.test.ts.
 */
export interface ArtisanGroupItem {
  /** Clé de la rubrique dans ARTISAN_NAV_ITEMS (composables/useArtisanSpace.ts). */
  key: string
  label: string
}

export interface ArtisanGroup {
  key: 'apercu' | 'interventions' | 'facturation' | 'messages' | 'compte'
  label: string
  items: ArtisanGroupItem[]
}

export const ARTISAN_GROUPS: ArtisanGroup[] = [
  { key: 'apercu', label: 'Aperçu', items: [{ key: 'apercu', label: 'Aperçu' }] },
  {
    key: 'interventions',
    label: 'Interventions',
    items: [
      { key: 'missions', label: 'Mes interventions' },
      { key: 'planning', label: 'À faire' },
      { key: 'partenaires', label: 'Partenaires' }
    ]
  },
  { key: 'facturation', label: 'Facturation', items: [{ key: 'facturation', label: 'Facturation' }] },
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
