/**
 * Connexion avec Google (décision produit du 21/12/2026). L'API sait déjà connecter quelqu'un avec
 * un jeton d'identité Firebase (`POST /auth/google`, compte créé à la première connexion), mais le
 * site n'a pas encore la configuration web du projet Firebase de l'API (BACKEND-ISSUES #111) : le
 * bouton reste masqué tant qu'elle n'est pas fournie (NUXT_PUBLIC_FIREBASE_API_KEY,
 * NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NUXT_PUBLIC_FIREBASE_PROJECT_ID).
 */
export interface FirebaseWebConfig {
  apiKey?: string
  authDomain?: string
  projectId?: string
}

/** Version du SDK Firebase chargée depuis le CDN officiel, seulement au toucher du bouton. */
export const FIREBASE_SDK_URL = 'https://www.gstatic.com/firebasejs/10.12.2'

export function googleSignInAvailable(config: FirebaseWebConfig): boolean {
  return !!(config.apiKey?.trim() && config.authDomain?.trim() && config.projectId?.trim())
}

/**
 * Message à afficher pour une erreur Firebase, ou `null` quand l'utilisateur a simplement fermé
 * la fenêtre Google (ce n'est pas une erreur à lui signaler).
 */
export function googleErrorText(code: string | undefined): string | null {
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') return null
  if (code === 'auth/popup-blocked') return 'Votre navigateur a bloqué la fenêtre Google. Autorisez les fenêtres pour ce site, puis réessayez.'
  if (code === 'auth/network-request-failed') return 'Pas de connexion internet. Vérifiez votre réseau, puis réessayez.'
  return 'La connexion avec Google a échoué. Réessayez, ou continuez avec votre adresse email.'
}

/** « Sèdjro Aholou » → prénom « Sèdjro », nom « Aholou » : pour pré-remplir l'inscription, toujours modifiable. */
export function splitDisplayName(displayName: string | null | undefined): { firstName: string; lastName: string } {
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}
