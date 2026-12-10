import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { paySplit } from '~/utils/payFlow'

/**
 * Payer un loyer, un séjour ou la caution et l'avance en un seul bouton (audit « utilisateur le
 * moins instruit », #6) : le portefeuille sert d'abord, Mobile Money paie le reste, puis le débit
 * habituel part aussitôt. Avant, il fallait recharger, revenir, puis payer — dans un autre onglet
 * pour un séjour, pendant que le délai de 15 minutes courait.
 *
 * - `form`          : montant, et moyen de paiement si Mobile Money est nécessaire ;
 * - `momo`          : paiement Mobile Money en cours (voir useMobileMoneyCheckout) ;
 * - `settling`      : règlement sur le portefeuille ;
 * - `settle-failed` : l'argent est arrivé mais le règlement a échoué — on ne repaie jamais, on réessaie le règlement ;
 * - `done`.
 */
export type PayFlowStep = 'form' | 'momo' | 'settling' | 'settle-failed' | 'done'

export interface PayFlowOptions {
  total: MaybeRefOrGetter<number>
  /** Libellé de la transaction Mobile Money (« Loyer du 5 mars — F3 Étoile »). */
  description: () => string
  /** Débit final sur le portefeuille ; lève une erreur en cas d'échec. */
  settle: () => Promise<void>
  /** Après un échec réseau : relit l'état et dit si le règlement est en fait passé. */
  wasSettled?: () => Promise<boolean>
  failureText: string
}

export function useTenantPayFlow(opts: PayFlowOptions) {
  const wallet = useTenantWallet()
  const momo = useMobileMoneyCheckout()
  const step = ref<PayFlowStep>('form')
  const error = ref('')

  const walletReady = computed(() => wallet.state.value === 'success')
  const total = computed(() => toValue(opts.total))
  const split = computed(() => paySplit(total.value, walletReady.value ? wallet.spendable.value : 0))
  const needsMomo = computed(() => walletReady.value && split.value.toCharge > 0)
  const momoError = computed(() => (needsMomo.value ? momo.validate(split.value.toCharge) : null))
  /** Le bouton reste actif : un appui sans numéro dit ce qui manque, au lieu d'un bouton grisé muet. */
  const attempted = ref(false)
  const shownMomoError = computed(() => (attempted.value ? momoError.value : null))
  const canPay = computed(() => walletReady.value && total.value > 0 && (!needsMomo.value || momo.gatewaysState.value === 'ready'))

  watch(needsMomo, (v) => {
    if (v && momo.gatewaysState.value === 'idle') momo.loadGateways()
  }, { immediate: true })

  async function settleNow() {
    step.value = 'settling'
    error.value = ''
    try {
      await opts.settle()
      step.value = 'done'
    } catch (e) {
      // Une erreur réseau peut cacher un règlement passé : on relit avant de proposer de réessayer.
      if (opts.wasSettled && await opts.wasSettled().catch(() => false)) {
        step.value = 'done'
        return
      }
      error.value = e instanceof ApiRequestError ? errorText(e.mapped, opts.failureText) : opts.failureText
      step.value = 'settle-failed'
    }
  }

  async function start() {
    if (!canPay.value) return
    error.value = ''
    if (!needsMomo.value) return settleNow()
    if (momoError.value) {
      attempted.value = true
      return
    }
    step.value = 'momo'
    const outcome = await momo.pay(split.value.toCharge, opts.description())
    if (outcome === 'done') {
      await wallet.reload()
      await settleNow()
    }
    // 'timeout' et 'error' restent affichés par l'écran d'attente ; 'cancelled' : la fenêtre se ferme.
  }

  /** Délai dépassé : une vérification de plus ; si l'argent est arrivé, le règlement part aussitôt. */
  async function checkAgain() {
    if (await momo.checkAgain()) {
      await wallet.reload()
      await settleNow()
    }
  }

  function backToForm() {
    attempted.value = false
    momo.reset()
    step.value = 'form'
    error.value = ''
    wallet.reload()
  }

  const busy = computed(() => step.value === 'settling' || momo.busy.value)
  /** Libellé du bouton : le montant réellement demandé, et « par Mobile Money » seulement si c'est le cas. */
  const ctaLabel = computed(() => {
    if (!needsMomo.value) return `Payer ${formatFcfaShort(total.value)}`
    return momo.needsPhone.value ? `Payer ${formatFcfaShort(split.value.toCharge)} par Mobile Money` : `Payer ${formatFcfaShort(split.value.toCharge)}`
  })

  return { wallet, momo, step, error, split, walletReady, needsMomo, momoError, shownMomoError, canPay, busy, ctaLabel, start, settleNow, checkAgain, backToForm }
}
