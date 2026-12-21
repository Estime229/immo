import type { UserRole } from '~/types/auth'

/** Lecture en cours, partagée par les appelants (client seulement : voir `load`). */
let inflight: Promise<UserRole[] | null> | null = null

/**
 * Rôles du compte (GET /auth/roles), dans le même état que la garde des espaces
 * (middleware/auth.global.ts, clé `authRoles`). L'interrupteur `Locataire | Propriétaire`
 * et le menu « Compte » les lisent : les layouts locataire et pro les chargent une fois au
 * montage, sans bloquer l'affichage (avant, ils n'étaient lus qu'à l'ouverture du menu).
 *
 * `null` : pas encore lus, ou effacés par `addRole` / `switchRole` (useAuthApi), qui changent
 * la liste — l'espace suivant les relit à son montage.
 */
export function useAccountRoles() {
  const roles = useState<UserRole[] | null>('authRoles', () => null)
  const user = useAuthUser()
  const auth = useAuthApi()

  /**
   * Lit les rôles s'ils ne le sont pas déjà. Ne lève jamais : en cas d'échec, renvoie le rôle
   * actif seul, comme la garde des espaces, sans le garder (un prochain appel réessaie). Un compte
   * propriétaire mal lu se voit alors proposer d'ajouter le rôle : opération idempotente côté API.
   */
  async function load(): Promise<UserRole[] | null> {
    if (roles.value) return roles.value
    const u = user.value
    if (import.meta.server || !u) return null
    if (!inflight) {
      inflight = auth.fetchRoles()
        .then(res => (roles.value = res.roles))
        .catch(() => [u.role])
        .finally(() => { inflight = null })
    }
    return inflight
  }

  return { roles, load }
}
