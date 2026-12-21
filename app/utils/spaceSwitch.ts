import type { UserRole } from '~/types/auth'
import { roleHomePath, roleLabel } from '~/utils/roleRoutes'

/**
 * Un compte, deux espaces (décision produit, décembre 2026) : tout compte est locataire
 * (`POST /auth/verify-otp` le crée avec `roles: ['tenant']`) et devient propriétaire en ajoutant
 * `landlord` (`/onboarding/finalize` ou `POST /user/roles`). Cette version ne vise que les
 * propriétaires, avec ou sans société : pas d'inscription agence ou agent sur le site.
 *
 * Un seul vocabulaire visible, partout où l'on change d'espace (interrupteur des layouts,
 * menu « Compte », bouton de l'île, message de bascule automatique) : « Espace locataire » et
 * « Espace propriétaire ». Avant, le même endroit s'appelait « Mon espace pro », « Mon espace »,
 * « Espace pro » ou « hôte » selon l'écran. Un compte agence ou agent, créé par l'admin, garde le
 * nom de son rôle (« Espace agence », « Espace agent »).
 *
 * Logique pure, testée dans tests/spaceSwitch.test.ts.
 */

/** Les deux espaces reliés par l'interrupteur. L'artisan et l'admin restent à part. */
export type SwitchableSpace = 'locataire' | 'pro'

/** Rôles de l'espace propriétaire (`/pro`), dans l'ordre de préférence quand un compte en a plusieurs. */
export const OWNER_ROLES: readonly UserRole[] = ['landlord', 'agency', 'agent']

export function isOwnerRole(role: UserRole | null | undefined): boolean {
  return !!role && OWNER_ROLES.includes(role)
}

/**
 * Rôle propriétaire du compte : l'actif s'il en est un (un compte agence reste « agence »),
 * sinon le premier qu'il possède ; `null` s'il n'en a aucun (compte seulement locataire).
 */
export function ownerRoleOf(roles: readonly UserRole[], activeRole?: UserRole | null): UserRole | null {
  if (isOwnerRole(activeRole)) return activeRole!
  return OWNER_ROLES.find(r => roles.includes(r)) ?? null
}

const SPACE_NAMES: Record<UserRole, string> = {
  tenant: 'Espace locataire',
  landlord: 'Espace propriétaire',
  agency: 'Espace agence',
  agent: 'Espace agent',
  artisan: 'Espace artisan',
  admin: 'Administration'
}

/** Nom affiché de l'espace d'un rôle (bouton de l'île, menu du compte). */
export function spaceName(role: UserRole): string {
  return SPACE_NAMES[role] ?? 'Mon espace'
}

/** Libellé du segment propriétaire de l'interrupteur : « Propriétaire », ou « Agence » / « Agent ». */
export function ownerSegmentLabel(roles: readonly UserRole[], activeRole?: UserRole | null): string {
  return roleLabel(ownerRoleOf(roles, activeRole) ?? 'landlord')
}

export type SpaceToggleAction =
  /** Segment de l'espace courant : rien à faire. */
  | { kind: 'none' }
  /** `auth.switchRole(role)` puis `navigateTo(path)`. */
  | { kind: 'switch'; role: UserRole; path: string }
  /** Le rôle actif convient déjà (ou l'espace est ouvert à tous) : simple navigation. */
  | { kind: 'go'; path: string }
  /** Compte seulement locataire : ouvrir la fenêtre « Mettre un bien en location ». */
  | { kind: 'offer' }

/**
 * Effet d'un clic sur un segment de l'interrupteur `Locataire | Propriétaire`.
 * - Propriétaire : bascule vers le rôle propriétaire du compte ; sans ce rôle, la fenêtre
 *   « Mettre un bien en location » (ajouter le rôle n'est jamais fait en silence).
 * - Locataire : bascule vers `tenant`. Un compte qui ne l'a pas (agence créée par l'admin) y va
 *   quand même : l'espace locataire est ouvert à tous (voir `spaceAccess`, utils/roleRoutes.ts).
 */
export function spaceToggleAction(
  target: SwitchableSpace,
  current: SwitchableSpace,
  roles: readonly UserRole[],
  activeRole: UserRole | null | undefined
): SpaceToggleAction {
  if (target === current) return { kind: 'none' }
  if (target === 'pro') {
    const owner = ownerRoleOf(roles, activeRole)
    if (!owner) return { kind: 'offer' }
    if (owner === activeRole) return { kind: 'go', path: roleHomePath(owner) }
    return { kind: 'switch', role: owner, path: roleHomePath(owner) }
  }
  if (activeRole === 'tenant' || !roles.includes('tenant')) return { kind: 'go', path: '/locataire' }
  return { kind: 'switch', role: 'tenant', path: '/locataire' }
}

/**
 * Rôles proposés par le menu « Compte » des espaces. Là où l'interrupteur est affiché (espaces
 * locataire et propriétaire), il couvre déjà ces deux espaces : le menu ne garde que les autres
 * (l'artisan, par exemple). Ailleurs (espace artisan), il les liste tous, comme avant.
 */
export function menuSwitchRoles(roles: readonly UserRole[], activeRole: UserRole | null | undefined, hasSpaceToggle: boolean): UserRole[] {
  return roles.filter(r => r !== activeRole && !(hasSpaceToggle && (r === 'tenant' || isOwnerRole(r))))
}

/**
 * Message affiché quand la garde des espaces (middleware/auth.global.ts) a changé le rôle actif
 * d'elle-même — lien d'une notification ou d'un e-mail vers l'autre espace. `null` hors des
 * espaces locataire et propriétaire : l'espace artisan ne l'affiche pas.
 */
export function autoSwitchNotice(role: UserRole): string | null {
  if (role !== 'tenant' && !isOwnerRole(role)) return null
  return `Vous êtes dans votre ${spaceName(role).toLowerCase()}`
}
