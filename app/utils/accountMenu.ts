import type { UserRole } from '~/types/auth'

/**
 * Bloc « activité » du menu du compte (en-tête public) : les pages que l'on rouvre le plus
 * souvent, propres au rôle actif — sur le modèle d'Airbnb (Favoris, Voyages, Messages, Profil).
 * Logique pure, testée dans tests/accountMenu.test.ts.
 */
export type AccountLinkKey = 'favoris' | 'demarches' | 'reservations' | 'missions' | 'messages' | 'profil'

export interface AccountLink {
  key: AccountLinkKey
  label: string
  to: string
}

const FAVORIS: AccountLink = { key: 'favoris', label: 'Favoris', to: '/favoris' }

export function accountLinks(role: UserRole): AccountLink[] {
  switch (role) {
    case 'tenant':
      return [
        FAVORIS,
        { key: 'demarches', label: 'Mes démarches', to: '/locataire/demarches' },
        { key: 'messages', label: 'Messages', to: '/locataire/messages' },
        { key: 'profil', label: 'Profil', to: '/locataire/profil' }
      ]
    case 'landlord':
    case 'agent':
    case 'agency':
      return [
        FAVORIS,
        { key: 'reservations', label: 'Séjours', to: '/pro/reservations' },
        { key: 'messages', label: 'Messages', to: '/pro/messages' },
        { key: 'profil', label: 'Profil', to: '/pro/profil' }
      ]
    case 'artisan':
      return [
        { key: 'missions', label: 'Mes interventions', to: '/artisan/missions' },
        { key: 'messages', label: 'Messages', to: '/artisan/messages' },
        { key: 'profil', label: 'Profil', to: '/artisan/profil' }
      ]
    default:
      // Admin : pas de messagerie ni de profil public — « Mon espace » suffit.
      return []
  }
}

/** Les rôles qui peuvent déjà publier : le bloc « Mettre un bien en location » ne leur est pas proposé. */
export function canPublish(role: UserRole | undefined): boolean {
  return role === 'landlord' || role === 'agent' || role === 'agency'
}
