/**
 * Navigation de l'espace locataire : les 14 rubriques sont regroupées en 5 pages, sur le modèle
 * d'Airbnb (Voyages, Favoris, Messages, Profil). Les routes ne changent pas — les liens des
 * notifications, des e-mails et des invitations continuent de fonctionner : un groupe est une
 * entrée de menu, et ses rubriques deviennent des onglets en haut de la page.
 * Logique pure, testée dans tests/tenantNav.test.ts.
 */
export interface TenantGroupItem {
  /** Clé de la rubrique dans NAV_ITEMS (composables/useTenantSpace.ts). */
  key: string
  /** Libellé de l'onglet, plus court que celui du menu complet. */
  label: string
}

export interface TenantGroup {
  key: 'logement' | 'sejours' | 'favoris' | 'messages' | 'compte'
  label: string
  items: TenantGroupItem[]
}

export const TENANT_GROUPS: TenantGroup[] = [
  {
    key: 'logement',
    label: 'Mon logement',
    items: [
      { key: 'dash', label: 'Aperçu' },
      { key: 'bail', label: 'Ma location' },
      { key: 'edl', label: 'État des lieux' },
      { key: 'signalements', label: 'Signalements' }
    ]
  },
  {
    /* « Mes démarches » (audit #8) : l'onglet « Tout » réunit visites, candidatures, séjours et
       demandes, une ligne par logement ; les autres onglets gardent le détail et l'historique. */
    key: 'sejours',
    label: 'Mes démarches',
    items: [
      { key: 'demarches', label: 'Tout' },
      { key: 'visites', label: 'Visites' },
      { key: 'candidatures', label: 'Candidatures' },
      { key: 'reservations', label: 'Séjours' },
      { key: 'demandes', label: 'Demandes' }
    ]
  },
  /* Favoris : la page publique `/favoris`, la même pour tous (visiteur, locataire, propriétaire). */
  { key: 'favoris', label: 'Favoris', items: [{ key: 'favoris', label: 'Favoris' }] },
  { key: 'messages', label: 'Messages', items: [{ key: 'messages', label: 'Messages' }] },
  {
    key: 'compte',
    label: 'Compte',
    items: [
      { key: 'profil', label: 'Profil' },
      { key: 'wallet', label: 'Portefeuille' },
      { key: 'guide', label: 'Aide' }
    ]
  }
]

/** Groupe qui contient une rubrique ; `undefined` pour une clé inconnue. */
export function tenantGroupOf(itemKey: string): TenantGroup | undefined {
  return TENANT_GROUPS.find(g => g.items.some(i => i.key === itemKey))
}

/** Pastille d'un groupe : somme des compteurs de ses rubriques (« 99+ » au-delà), vide si aucun. */
export function groupBadge(g: { items: readonly { key: string }[] }, countOf: (itemKey: string) => string): string {
  const total = g.items.reduce((sum, i) => sum + (Number.parseInt(countOf(i.key), 10) || 0), 0)
  return total ? (total > 99 ? '99+' : String(total)) : ''
}
