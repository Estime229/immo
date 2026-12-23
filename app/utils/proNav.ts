/**
 * Logique pure de la navigation de l'espace pro (barre latérale, menu mobile,
 * onglets « Candidats ») — isolée ici pour être testée sans monter le layout
 * (voir tests/proNav.test.ts).
 */

export interface ProNavItem {
  key: string
  to: string
  /** Autres pages qui allument cette entrée (ex. « Candidats » sur Visites et Candidatures). */
  alsoActiveOn?: readonly string[]
  /**
   * Rubrique « avancée » (Artisans) : masquée du menu en V1,
   * réaffichée par `runtimeConfig.public.proAdvanced`. La page reste joignable
   * par son URL (notifications, alertes).
   */
  advanced?: boolean
  /**
   * Rubrique retirée du menu, avec ou sans le drapeau `proAdvanced`. La page reste en place et
   * garde son titre si on l'ouvre par son URL.
   *
   * Seule concernée : « Mandats » (décision produit, décembre 2026 : cette version ne vise que les
   * propriétaires, avec ou sans société). La page ne peut pas fonctionner : l'API exige que l'agent
   * invité ait le rôle `agent`, et personne ne peut l'obtenir sur le site (pas d'inscription agence
   * ou agent). pages/pro/mandats.vue n'est pas supprimée : elle reviendra avec les agences.
   */
  hidden?: boolean
}

export interface ProNavGroupLike<T extends ProNavItem> {
  header: string
  items: readonly T[]
}

/**
 * Valeur du drapeau `proAdvanced`. Nuxt convertit `NUXT_PUBLIC_PRO_ADVANCED=true`
 * en booléen, mais une valeur passée telle quelle (« 1 », « true » en chaîne) ne
 * doit pas réafficher le menu par erreur ni le laisser masqué : on n'accepte que
 * les formes explicites du « oui ».
 */
export function isProAdvanced(raw: unknown): boolean {
  if (typeof raw === 'string') return ['true', '1'].includes(raw.trim().toLowerCase())
  return raw === true || raw === 1
}

/** Rubrique affichée au menu : jamais si elle est retirée (`hidden`), et les avancées seulement avec le drapeau. */
function isShown(item: { advanced?: boolean; hidden?: boolean }, advanced: boolean): boolean {
  return !item.hidden && (advanced || !item.advanced)
}

/** Menu affiché : sans le drapeau, les rubriques avancées disparaissent, et un groupe vidé perd son intitulé. */
export function visibleNavGroups<T extends ProNavItem>(groups: ReadonlyArray<ProNavGroupLike<T>>, advanced: boolean): Array<{ header: string; items: T[] }> {
  return groups
    .map(g => ({ header: g.header, items: g.items.filter(i => isShown(i, advanced)) }))
    .filter(g => g.items.length > 0)
}

function pathMatches(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`)
}

/**
 * Entrée de menu correspondant à une page. Calculée sur toutes les entrées, y
 * compris celles masquées du menu : `/pro/artisans` garde son titre
 * « Artisans » au lieu de retomber sur « Accueil ». La racine (`/pro`) n'est
 * jamais un préfixe : sinon toutes les sous-pages seraient « Accueil ».
 */
export function navKeyForPath<T extends ProNavItem>(items: readonly T[], path: string, root = '/pro', fallback = 'apercu'): string {
  let best: { key: string; length: number } | null = null
  for (const item of items) {
    for (const p of [item.to, ...(item.alsoActiveOn ?? [])]) {
      const ok = p === root ? path === root : pathMatches(path, p)
      if (ok && (!best || p.length > best.length)) best = { key: item.key, length: p.length }
    }
  }
  return best?.key ?? fallback
}

/**
 * Les trois pages réunies sous l'entrée « Candidats » : d'abord ce qui attend une
 * réponse (candidatures, visites), puis les demandes de tout le marché.
 * Chacune garde son URL (liens des notifications, des alertes et du guide).
 */
export const TENANT_TABS = [
  { key: 'candidatures', to: '/pro/candidatures', label: 'Candidatures' },
  { key: 'visites', to: '/pro/visites', label: 'Visites' },
  { key: 'demandes', to: '/pro/demandes', label: 'Demandes' }
] as const

export type TenantTabKey = typeof TENANT_TABS[number]['key']
export type TenantCounts = Partial<Record<TenantTabKey, number>>

/**
 * Onglets qui comptent dans le badge « Candidats » : seulement ce qui attend une réponse du
 * propriétaire (visites à traiter, candidatures en attente). Les demandes sont celles de tout
 * le marché : leur total resterait élevé en permanence et le badge ne signalerait plus rien.
 * Leur compteur reste affiché sur l'onglet Demandes lui-même.
 */
const BADGE_TABS: readonly TenantTabKey[] = ['visites', 'candidatures']

/** Badge de l'entrée « Candidats » : la somme des compteurs connus, un compteur absent (appel échoué) ne compte pas. */
export function tenantsBadgeCount(counts: TenantCounts): number {
  return BADGE_TABS.reduce((sum, key) => {
    const n = counts[key]
    return sum + (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)
  }, 0)
}

/** Libellé d'un badge de menu : vide à zéro (pas de « 0 » qui attire l'œil pour rien), plafonné à « 99+ ». */
export function navBadgeLabel(n: number | undefined): string {
  if (!n || n <= 0) return ''
  return n > 99 ? '99+' : String(n)
}

/**
 * Les rubriques du menu pro regroupées en pages, comme l'espace locataire (voir utils/tenantNav.ts) :
 * un groupe est une entrée de menu, ses rubriques deviennent des onglets en haut de la page. Les
 * routes ne changent pas. « Équipe et partenaires » se réduit à « Équipe » tant que le drapeau
 * `proAdvanced` masque Artisans. « Compte » n'est pas dans la barre latérale : le bouton
 * « Compte » de l'en-tête y mène déjà.
 */
export interface ProGroupItem {
  key: string
  label: string
  advanced?: boolean
  /** Retirée du menu dans tous les cas (voir `ProNavItem.hidden`). */
  hidden?: boolean
}

export interface ProGroup {
  key: 'accueil' | 'biens' | 'candidats' | 'locations' | 'reseau' | 'argent' | 'messages' | 'compte'
  label: string
  items: ProGroupItem[]
}

export const PRO_GROUPS: ProGroup[] = [
  { key: 'accueil', label: 'Accueil', items: [{ key: 'apercu', label: 'Accueil' }] },
  {
    key: 'biens',
    label: 'Mes biens',
    items: [
      { key: 'biens', label: 'Tous mes biens' },
      { key: 'tarifs', label: 'Tarifs et disponibilité' },
      { key: 'documents', label: 'Documents' }
    ]
  },
  {
    /* Avant / après la signature : « Activité locative » réunissait sept onglets, le dernier hors écran. */
    key: 'candidats',
    label: 'Candidats',
    items: [{ key: 'locataires', label: 'Candidats' }]
  },
  {
    key: 'locations',
    label: 'Locations',
    items: [
      { key: 'baux', label: 'Baux' },
      { key: 'reservations', label: 'Séjours' },
      { key: 'edl', label: 'États des lieux' },
      { key: 'signalements', label: 'Signalements' }
    ]
  },
  {
    key: 'reseau',
    label: 'Équipe et partenaires',
    items: [
      { key: 'equipe', label: 'Équipe' },
      // Retirée du menu, même avec le drapeau : voir `ProNavItem.hidden`.
      { key: 'mandats', label: 'Mandats', hidden: true },
      { key: 'artisans', label: 'Artisans', advanced: true }
    ]
  },
  {
    key: 'argent',
    label: 'Argent',
    items: [
      { key: 'wallet', label: 'Solde' },
      { key: 'comptabilite', label: 'Comptabilité' },
      { key: 'impots', label: 'Impôts' }
    ]
  },
  { key: 'messages', label: 'Messages', items: [{ key: 'messages', label: 'Messages' }] },
  {
    key: 'compte',
    label: 'Compte',
    items: [
      { key: 'profil', label: 'Profil' },
      { key: 'guide', label: 'Aide' }
    ]
  }
]

/** Groupes affichés : sans le drapeau, les rubriques avancées disparaissent, et un groupe vidé avec elles. Les rubriques retirées (`hidden`) n'y sont jamais. Un groupe réduit à une page prend le nom de cette page. */
export function visibleProGroups(advanced: boolean): ProGroup[] {
  return PRO_GROUPS
    .map(g => ({ ...g, items: g.items.filter(i => isShown(i, advanced)) }))
    .filter(g => g.items.length > 0)
    .map(g => (g.items.length === 1 ? { ...g, label: g.items[0]!.label } : g))
}

/** Groupe (affiché) d'une rubrique ; `undefined` si elle est masquée (ex. `/pro/artisans` ouverte par son URL en V1) ou inconnue. */
export function proGroupOf(itemKey: string, advanced: boolean): ProGroup | undefined {
  return visibleProGroups(advanced).find(g => g.items.some(i => i.key === itemKey))
}
