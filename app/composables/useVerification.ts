import { stageAllows, verificationStage, type VerificationLevel, type VerificationStage } from '~/utils/kycStatus'
import { isDossierSubmitted } from '~/utils/kycWizard'
import { apiRoleToSignupRole } from '~/utils/onboarding'
import { protectedFileExists } from '~/utils/protectedFile'

/**
 * Droits liés à la vérification d'identité, partagés par tous les espaces.
 *
 * - `canAct` : l'API acceptera les actions gardées par `VerifiedUserGuard`
 *   (créer, envoyer ou signer un bail, retirer de l'argent, demander un artisan).
 * - `requireVerified('demander une intervention')` : à appeler au clic sur une action
 *   verrouillée. Renvoie `true` si on peut continuer ; sinon ouvre la fenêtre
 *   explicative (`<LayoutVerificationGate>`, montée une fois dans app.vue) et
 *   renvoie `false`. Utilisation : `@click="requireVerified('…') && open()"`.
 * - `requireDeposited('payer ce séjour')` : même chose, mais une pièce déposée
 *   (en cours d'examen) suffit. Sert au paiement d'un séjour (décision du
 *   21/12/2026 : l'équipe valide la pièce avant l'arrivée).
 * - `await ensureDeposited('réserver ce séjour', retour)` : idem, en relisant le dossier.
 *
 * Tant que l'utilisateur n'est pas chargé, on laisse passer : la page gère déjà
 * la connexion, et l'API reste le dernier rempart (403 traduit par apiErrors).
 */
export function useVerification() {
  const user = useAuthUser()
  /**
   * Dossier déposé (`isDossierSubmitted` : la pièce d'identité, plus un justificatif pour l'artisan) ?
   * Même règle et mêmes sources que l'introduction de /kyc : `GET /user/:id/id-card` (200 = présente)
   * et `GET /kyc/documents/mine`. `has_id_card` de /auth/me n'est pas fiable.
   * Chargé une fois par session, seulement pour un compte non vérifié.
   */
  const submitted = useState<{ userId: string; value: boolean } | null>('verification-submitted', () => null)
  const gate = useState<{ action: string; redirect: string; level: VerificationLevel } | null>('verification-gate', () => null)
  const route = useRoute()

  const stage = computed<VerificationStage>(() => verificationStage(user.value, submitted.value?.userId === user.value?.id && submitted.value?.value === true))
  const canAct = computed(() => !user.value || stage.value === 'verified')

  async function loadSubmitted() {
    const u = user.value
    if (!import.meta.client || !u || u.is_verified || submitted.value?.userId === u.id) return
    submitted.value = { userId: u.id, value: false }
    try {
      const kyc = useKycApi()
      const idCard = await protectedFileExists(kyc.idCardDownloadUrl(u.id), useApiAuth().accessToken.value)
      const role = apiRoleToSignupRole(u.role) ?? 'locataire'
      // Les justificatifs ne comptent que pour l'artisan : inutile de les lire pour les autres.
      const docCount = idCard === true && role === 'artisan' ? (await kyc.listMine()).length : 0
      submitted.value = { userId: u.id, value: isDossierSubmitted({ idCardOnFile: idCard === true, docCount, role }) }
    } catch {
      // Sans réponse, on reste sur « à faire » : le parcours /kyc affichera le vrai état.
    }
  }
  watch(() => user.value?.id, () => { void loadSubmitted() }, { immediate: true })

  /** Relit l'état du dossier — au montage d'un espace, pour refléter un dépôt fait entre-temps sur /kyc. */
  function refreshSubmitted() {
    if (submitted.value?.userId === user.value?.id) submitted.value = null
    return loadSubmitted()
  }

  function requireVerified(action: string) {
    if (canAct.value) return true
    gate.value = { action, redirect: route.fullPath, level: 'verified' }
    return false
  }
  /** Une pièce déposée suffit (en cours d'examen ou validée). Tant que l'utilisateur n'est pas chargé, on laisse passer. */
  function requireDeposited(action: string, redirect = route.fullPath) {
    if (!user.value || stageAllows(stage.value, 'deposited')) return true
    gate.value = { action, redirect, level: 'deposited' }
    return false
  }
  /**
   * Comme `requireDeposited`, mais relit d'abord le dossier : juste après une connexion ou un dépôt
   * sur /kyc, l'état en mémoire dit encore « à faire » pour une pièce déjà déposée.
   */
  async function ensureDeposited(action: string, redirect?: string) {
    if (user.value && !stageAllows(stage.value, 'deposited')) await refreshSubmitted()
    return requireDeposited(action, redirect)
  }

  function closeGate() {
    gate.value = null
  }

  return { stage, canAct, gate, requireVerified, requireDeposited, ensureDeposited, closeGate, refreshSubmitted }
}
