/**
 * Logique pure de la navigation mobile (barre d'onglets du bas) et de la
 * bannière « Téléchargez l'application » — isolée ici pour être testée sans
 * monter de composant (voir tests/mobileNav.test.ts).
 */
import type { UserRole } from '~/types/auth'
import { accountLinks } from '~/utils/accountMenu'
import { roleHomePath } from '~/utils/roleRoutes'

export type NavIconName =
  | 'search' | 'heart' | 'plus' | 'message' | 'user' | 'menu' | 'grid'
  | 'key' | 'wallet' | 'building' | 'inbox' | 'wrench' | 'calendar' | 'receipt' | 'list'

export interface MobileTab {
  key: string
  label: string
  icon: NavIconName
  /** Absent : l'onglet est un bouton (ex. « Menu ») et la barre émet `select`. */
  to?: string
  active: boolean
  badge?: string
}

export type MobilePlatform = 'ios' | 'android' | 'other'

/** iPadOS 13+ se présente comme un Mac : seul `maxTouchPoints` (client uniquement) le trahit. */
export function detectMobilePlatform(userAgent: string | null | undefined, maxTouchPoints = 0): MobilePlatform {
  const ua = userAgent ?? ''
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/macintosh/i.test(ua) && maxTouchPoints > 1) return 'ios'
  return 'other'
}

export interface StoreUrls {
  ios: string
  android: string
}

/**
 * Lien du store adapté à l'appareil. Plateforme inconnue : Google Play d'abord
 * (Android est très largement majoritaire au Bénin), puis l'App Store. Chaîne
 * vide si aucun lien n'est configuré — la bannière annonce alors l'application
 * sans bouton cliquable plutôt qu'un lien mort.
 */
export function pickStoreUrl(platform: MobilePlatform, urls: StoreUrls): string {
  if (platform === 'ios') return urls.ios
  if (platform === 'android') return urls.android
  return urls.android || urls.ios
}

export function platformSubtitle(platform: MobilePlatform): string {
  if (platform === 'ios') return 'Accès facile et rapide à Ekaaro, sur iPhone et iPad'
  if (platform === 'android') return 'Accès facile et rapide à Ekaaro, sur Android'
  return 'Accès facile et rapide à Ekaaro, sur iOS et Android'
}

export interface TabMatch {
  to: string
  /** Autres préfixes de chemin qui rendent l'onglet actif (ex. `/biens` pour « Explorer »). */
  alsoActiveOn?: readonly string[]
}

function pathMatches(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`)
}

/**
 * Onglet actif pour un chemin donné. Un onglet racine (`/`, `/pro`, `/locataire`,
 * `/artisan`) n'est actif que sur son chemin exact : sans ça « Aperçu » resterait
 * allumé sur toutes les sous-pages de l'espace. Les autres onglets couvrent aussi
 * leurs sous-pages (`/pro/biens/fiche` garde « Biens » actif).
 */
export function isTabActive(path: string, tab: TabMatch, rootPaths: readonly string[] = ['/', '/pro', '/locataire', '/artisan']): boolean {
  const own = rootPaths.includes(tab.to) ? path === tab.to : pathMatches(path, tab.to)
  return own || (tab.alsoActiveOn ?? []).some(p => pathMatches(path, p))
}

/** Messagerie de chaque rôle. L'admin n'en a pas : l'onglet disparaît plutôt que de mener nulle part. */
export const MESSAGES_PATHS: Partial<Record<UserRole, string>> = {
  tenant: '/locataire/messages',
  landlord: '/pro/messages',
  agent: '/pro/messages',
  agency: '/pro/messages',
  artisan: '/artisan/messages'
}

/**
 * Onglets du site public sur mobile (audit Airbnb D7), sur le modèle Explorer · Favoris · Voyages ·
 * Messages · Profil. Connecté, le dernier onglet est « Compte » et mène au profil du rôle actif
 * (avant : « Mon espace », vers le tableau de bord) ; le tableau de bord garde son onglet, « Espace »,
 * à la place de « Publier », qui reste dans le menu du compte et le pied de page. Non connecté :
 * « Publier » et « Connexion ». `loginTo` ramène à la page courante après la connexion.
 */
export function publicTabs(path: string, role: UserRole | null, opts: { loginTo: string; unread?: string }): MobileTab[] {
  const tabs: MobileTab[] = [
    { key: 'explorer', label: 'Explorer', icon: 'search', to: '/', active: isTabActive(path, { to: '/', alsoActiveOn: ['/recherche', '/biens', '/vitrine'] }) },
    { key: 'favoris', label: 'Favoris', icon: 'heart', to: '/favoris', active: isTabActive(path, { to: '/favoris' }) }
  ]
  if (!role) {
    tabs.push(
      { key: 'publier', label: 'Publier', icon: 'plus', to: '/louer', active: isTabActive(path, { to: '/louer' }) },
      { key: 'messages', label: 'Messages', icon: 'message', to: opts.loginTo, active: false },
      { key: 'connexion', label: 'Connexion', icon: 'user', to: opts.loginTo, active: false }
    )
    return tabs
  }
  // Un mot court : « Mon espace » était coupé à 360 px (« Mon esp… »), largeur d'un Android courant.
  tabs.push({ key: 'espace', label: 'Espace', icon: 'grid', to: roleHomePath(role), active: false })
  const messages = MESSAGES_PATHS[role]
  if (messages) tabs.push({ key: 'messages', label: 'Messages', icon: 'message', to: messages, active: false, badge: opts.unread || undefined })
  const profile = accountLinks(role).find(l => l.key === 'profil')?.to
  if (profile) tabs.push({ key: 'compte', label: 'Compte', icon: 'user', to: profile, active: false })
  return tabs
}
