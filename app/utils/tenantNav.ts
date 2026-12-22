/**
 * Navigation de l'espace locataire : 5 pages. Les routes ne changent pas (liens des notifications,
 * des e-mails et des invitations) : un groupe est une entrée de menu, et ses rubriques deviennent
 * des onglets en haut de la page. Logique pure, testée dans tests/tenantNav.test.ts.
 */
export interface TenantGroupItem {
  /** Clé de la rubrique dans NAV_ITEMS (composables/useTenantSpace.ts). */
  key: string
  /** Libellé de l'onglet, plus court que celui du menu complet. */
  label: string
  /** Page de détail, ouverte depuis la première rubrique du groupe : pas d'onglet, un lien de retour. */
  detail?: boolean
}

export interface TenantGroup {
  key: 'accueil' | 'location' | 'demarches' | 'messages' | 'compte'
  label: string
  items: TenantGroupItem[]
}

export const TENANT_GROUPS: TenantGroup[] = [
  { key: 'accueil', label: 'Accueil', items: [{ key: 'dash', label: 'Accueil' }] },
  {
    key: 'location',
    label: 'Ma location',
    items: [
      { key: 'bail', label: 'Mon bail' },
      { key: 'edl', label: 'État des lieux' },
      { key: 'signalements', label: 'Signalements' }
    ]
  },
  {
    /* Une seule liste, une ligne par logement : les cinq onglets d'avant montraient la même histoire
       en morceaux. Les pages de détail restent, ouvertes depuis chaque ligne. */
    key: 'demarches',
    label: 'Mes démarches',
    items: [
      { key: 'demarches', label: 'Mes démarches' },
      { key: 'visites', label: 'Visites', detail: true },
      { key: 'candidatures', label: 'Candidatures', detail: true },
      { key: 'reservations', label: 'Séjours', detail: true },
      { key: 'demandes', label: 'Demandes', detail: true }
    ]
  },
  { key: 'messages', label: 'Messages', items: [{ key: 'messages', label: 'Messages' }] },
  {
    key: 'compte',
    label: 'Compte',
    items: [
      { key: 'profil', label: 'Profil' },
      { key: 'wallet', label: 'Portefeuille' },
      /* Favoris : la page publique `/favoris`, la même pour tous (visiteur, locataire, propriétaire). */
      { key: 'favoris', label: 'Favoris' },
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
