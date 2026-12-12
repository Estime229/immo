import type { AuthResult } from '~/utils/sessionOutcome'
import type { UserRole as SignupRole } from '~/composables/useAuthRole'

/**
 * Fenêtre de connexion (`AuthModal`, montée une fois dans app.vue) : sur les pages publiques, une
 * action qui demande un compte (candidater, visiter, réserver, écrire, mettre en favori) ouvre cette
 * fenêtre au lieu d'envoyer sur /connexion. La personne reste sur l'annonce, et l'action reprend
 * d'elle-même une fois connectée (`onSuccess`). La page /connexion reste pour les espaces protégés,
 * les liens reçus et « Publier mon bien ».
 */
export interface AuthModalOptions {
  /** Complète « Pour … » sous le titre : « déposer votre candidature ». */
  reason?: string
  /** Profil proposé si un compte se crée (« Je cherche un logement » par défaut). */
  initialRole?: SignupRole
  /**
   * Action réservée aux comptes vérifiés : si un compte vient d'être créé, la fenêtre propose de
   * vérifier l'identité (retour à `redirect` ensuite) au lieu de lancer l'action, qui serait refusée.
   */
  verifyFor?: { action: string; redirect: string }
  /** Suite une fois connecté. Sans elle : on reste sur la page (un nouveau propriétaire ou artisan va dans son espace). */
  onSuccess?: (result: AuthResult) => void | Promise<void>
}

type StoredOptions = Omit<AuthModalOptions, 'onSuccess'>

/**
 * La suite à donner est une fonction : elle ne peut pas vivre dans `useState` (sérialisé pour le
 * rendu serveur). Gardée ici, côté navigateur seulement : `openAuth` ne fait rien côté serveur.
 */
let pendingSuccess: AuthModalOptions['onSuccess'] | null = null

export function useAuthModal() {
  const options = useState<StoredOptions | null>('authModal', () => null)
  const isOpen = computed(() => options.value !== null)

  function openAuth(opts: AuthModalOptions = {}) {
    if (import.meta.server) return
    const { onSuccess, ...rest } = opts
    pendingSuccess = onSuccess ?? null
    options.value = rest
  }

  function closeAuth() {
    options.value = null
    pendingSuccess = null
  }

  /** Rend la suite à donner une seule fois (une seconde connexion ne la rejoue pas). */
  function takeSuccess() {
    const next = pendingSuccess
    pendingSuccess = null
    return next
  }

  return { options, isOpen, openAuth, closeAuth, takeSuccess }
}
