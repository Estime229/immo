import type { CheckoutResult, PaymentGateway } from '~/types/wallet'
import { pollVerifyReturn } from '~/utils/paymentPolling'
import { gatewayNeedsPhone, gatewaySupported, normalizeBeninPhone, validateRecharge } from '~/utils/wallet'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Un paiement Mobile Money (ou FedaPay) qui se confirme tout seul (audit « utilisateur le moins
 * instruit », #7) : plus de bouton « J'ai terminé le paiement ». On interroge `verify-return`
 * (seule route qui confirme et crédite, voir paymentPolling.ts) jusqu'à la réponse, et tout de
 * suite quand la personne revient sur l'onglet après avoir payé sur la page FedaPay.
 *
 * - `waiting`  : demande envoyée au téléphone (ussd_push) ou bac à sable (mock) ;
 * - `redirect` : page de paiement ouverte dans un autre onglet ;
 * - `done`     : paiement confirmé, montant crédité sur le portefeuille ;
 * - `timeout`  : pas de réponse à temps — on ne dit jamais de repayer, on propose de revérifier ;
 * - `error`    : refus avant tout débit (validation, passerelle indisponible).
 */
export type MomoStep = 'idle' | 'waiting' | 'redirect' | 'done' | 'timeout' | 'error'
export type MomoOutcome = 'done' | 'timeout' | 'error' | 'cancelled'

/** Sondage borné : ~2 min pour une demande sur le téléphone, ~6 min pour une page de paiement. */
const ATTEMPTS = { phone: 30, redirect: 90 }
const INTERVAL_MS = 4000

/** Attente interrompue dès que la personne revient sur l'onglet (retour de la page FedaPay). */
function sleepOrFocus(ms: number) {
  return new Promise<void>((resolve) => {
    if (typeof window === 'undefined') return setTimeout(resolve, ms)
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener('focus', done)
      document.removeEventListener('visibilitychange', onVisible)
      resolve()
    }
    const onVisible = () => { if (document.visibilityState === 'visible') done() }
    const timer = setTimeout(done, ms)
    window.addEventListener('focus', done)
    document.addEventListener('visibilitychange', onVisible)
  })
}

export function useMobileMoneyCheckout() {
  const paymentApi = usePaymentApi()
  const currentUser = useAuthUser()

  const gateways = ref<PaymentGateway[]>([])
  const gatewaysState = ref<'idle' | 'loading' | 'error' | 'ready'>('idle')
  const selectedGatewayId = ref('')
  const selectedGateway = computed(() => gateways.value.find(g => g.id === selectedGatewayId.value) ?? null)
  /** La demande de paiement part sur ce numéro (accepté par checkout depuis la correction de #49). */
  const phone = ref('')
  const needsPhone = computed(() => !!selectedGateway.value && gatewayNeedsPhone(selectedGateway.value))

  const step = ref<MomoStep>('idle')
  const result = ref<CheckoutResult | null>(null)
  const amount = ref(0)
  const errorMessage = ref('')
  /** Le navigateur a bloqué l'ouverture de la page de paiement : on affiche un lien à toucher. */
  const popupBlocked = ref(false)
  const checking = ref(false)
  /** Démontage du composant : plus aucun sondage, définitivement. */
  let cancelled = false
  /** Chaque paiement lancé a son numéro : un ancien sondage s'arrête dès qu'un autre démarre ou qu'on revient au choix. */
  let runId = 0

  async function loadGateways() {
    if (!phone.value) phone.value = currentUser.value?.phone_number ?? ''
    gatewaysState.value = 'loading'
    try {
      // Kkiapay (widget JS tiers non chargé) retiré de la liste : le choisir menait à une erreur après avoir créé la transaction.
      gateways.value = (await paymentApi.fetchGateways()).filter(gatewaySupported)
      if (!gateways.value.some(g => g.id === selectedGatewayId.value)) selectedGatewayId.value = gateways.value[0]?.id ?? ''
      gatewaysState.value = 'ready'
    } catch {
      gateways.value = []
      gatewaysState.value = 'error'
    }
  }

  function validate(value: number): string | null {
    return validateRecharge({ amount: value, gateway: selectedGateway.value, phone: phone.value })
  }

  async function poll(res: CheckoutResult, id: number): Promise<MomoOutcome> {
    const outcome = await pollVerifyReturn(() => paymentApi.verifyReturn(res.transactionId, res.gateway), {
      maxAttempts: res.mode === 'redirect' ? ATTEMPTS.redirect : ATTEMPTS.phone,
      intervalMs: INTERVAL_MS,
      sleep: res.mode === 'redirect' ? sleepOrFocus : undefined,
      isCancelled: () => cancelled || id !== runId
    })
    if (outcome.outcome === 'cancelled') return 'cancelled'
    step.value = outcome.outcome === 'completed' ? 'done' : 'timeout'
    return step.value === 'done' ? 'done' : 'timeout'
  }

  /** Lance le paiement et attend sa confirmation. */
  async function pay(value: number, description: string): Promise<MomoOutcome> {
    const invalid = validate(value)
    if (invalid || !selectedGateway.value) {
      errorMessage.value = invalid ?? 'Choisissez un moyen de paiement.'
      step.value = 'error'
      return 'error'
    }
    const id = ++runId
    amount.value = value
    errorMessage.value = ''
    popupBlocked.value = false
    result.value = null
    step.value = 'waiting'
    try {
      const res = await paymentApi.checkout({
        gatewayId: selectedGateway.value.id,
        amount: value,
        description,
        ...(needsPhone.value ? { phoneNumber: normalizeBeninPhone(phone.value) ?? undefined } : {})
      })
      if (cancelled || id !== runId) return 'cancelled'
      result.value = res
      if (res.mode === 'widget') {
        errorMessage.value = "Ce moyen de paiement n'est pas encore disponible ici. Choisissez-en un autre."
        step.value = 'error'
        return 'error'
      }
      if (res.mode === 'redirect') {
        step.value = 'redirect'
        popupBlocked.value = !window.open(res.url, '_blank')
      }
      return await poll(res, id)
    } catch (e) {
      errorMessage.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le paiement n'a pas pu démarrer.") : "Le paiement n'a pas pu démarrer."
      step.value = 'error'
      return 'error'
    }
  }

  /** Après un délai dépassé : une vérification de plus, sans jamais relancer de paiement. */
  async function checkAgain(): Promise<boolean> {
    const res = result.value
    if (!res) return false
    checking.value = true
    try {
      const v = await paymentApi.verifyReturn(res.transactionId, res.gateway)
      if (v.verified) step.value = 'done'
      return v.verified
    } catch {
      return false
    } finally {
      checking.value = false
    }
  }

  function reset() {
    runId++
    step.value = 'idle'
    result.value = null
    errorMessage.value = ''
    popupBlocked.value = false
  }

  /**
   * Arrête le sondage en cours (fenêtre fermée). Avant : un drapeau jamais remis à zéro, si bien
   * qu'après une fermeture tout paiement suivant dans la même fenêtre restait sur « Vérification… »
   * (le paiement partait, mais plus aucune confirmation n'était demandée).
   */
  function cancel() { runId++ }
  onUnmounted(() => {
    cancelled = true
    runId++
  })

  const busy = computed(() => step.value === 'waiting' || step.value === 'redirect')

  return {
    gateways, gatewaysState, selectedGatewayId, selectedGateway, phone, needsPhone,
    step, result, amount, errorMessage, popupBlocked, checking, busy,
    loadGateways, validate, pay, checkAgain, reset, cancel
  }
}
