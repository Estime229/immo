/**
 * Message court après une bascule automatique de rôle (« Vous êtes dans votre espace
 * propriétaire ») : la garde des espaces (middleware/auth.global.ts) l'écrit, les layouts
 * locataire et pro l'affichent (components/layout/SpaceNotice.vue), puis il s'efface.
 * Pas de système de notifications dans le projet : un simple état partagé suffit.
 */
export function useSpaceNotice() {
  return useState<string | null>('spaceNotice', () => null)
}
