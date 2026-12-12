<script setup lang="ts">
import { Check } from '@lucide/vue'
import { applyMoneyInput, formatMoneyInput } from '~/utils/moneyInput'
import { RECHARGE_MIN } from '~/utils/wallet'

/**
 * Recharge Mobile Money du portefeuille, hors loyer : espace pro (payer une intervention
 * d'artisan). Côté locataire, la recharge vit dans `TenantPaymentModal` avec le loyer.
 * La confirmation arrive toute seule (`useMobileMoneyCheckout`), sans « J'ai terminé le paiement ».
 * `close(true)` quand la recharge est confirmée : l'appelant peut reprendre ce qu'il faisait.
 */
const props = defineProps<{
  open: boolean
  /** Montant proposé à l'ouverture, par exemple ce qui manque pour payer. */
  initialAmount?: number
  /** À quoi servira l'argent, affiché sous le montant. */
  purpose?: string
  /** Bouton final une fois la recharge confirmée (« Terminé » par défaut). */
  doneLabel?: string
}>()
const emit = defineEmits<{ close: [recharged: boolean] }>()

const momo = reactive(useMobileMoneyCheckout())
const wallet = useTenantWallet()

const amount = ref('')
/** Montant proposé à l'ouverture : le garder tel quel n'est pas une saisie à protéger. */
const prefilled = ref('')
const amountNum = computed(() => Number(amount.value) || 0)
const amountError = computed(() => (amount.value ? momo.validate(amountNum.value) : null))
const PRESETS = [25000, 50000, 100000]

watch(() => props.open, v => {
  if (!v) {
    momo.cancel()
    return
  }
  momo.reset()
  amount.value = props.initialAmount ? String(Math.max(Math.ceil(props.initialAmount), RECHARGE_MIN)) : ''
  prefilled.value = amount.value
  if (momo.gatewaysState !== 'ready') momo.loadGateways()
}, { immediate: true })

function onAmountInput(e: Event) {
  amount.value = applyMoneyInput(e)
}
async function submit() {
  if (amountError.value || !amountNum.value) return
  const outcome = await momo.pay(amountNum.value, 'Recharge du portefeuille Ekaaro')
  if (outcome === 'done') wallet.reload()
}
async function checkAgain() {
  if (await momo.checkAgain()) wallet.reload()
}

function close() {
  const recharged = momo.step === 'done'
  momo.cancel()
  emit('close', recharged)
}

/** Ne pas perdre une recharge entamée sur un clic à côté. */
const dirty = computed(() => momo.busy || (momo.step === 'idle' && !!amount.value && amount.value !== prefilled.value))
const title = computed(() => (momo.step === 'done' ? 'Recharge effectuée' : 'Recharger mon portefeuille'))
</script>

<template>
  <CoreModal help="paiement" :open="open" :title="title" width="460px" :dirty="dirty" @close="close">
    <template v-if="momo.step === 'idle'">
      <label class="block">
        <span class="mb-[7px] block text-[14px] font-bold">Montant à recharger</span>
        <span class="flex items-baseline gap-2 rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-[15px] py-3">
          <input :value="formatMoneyInput(amount)" inputmode="numeric" placeholder="0" aria-label="Montant à recharger" class="min-w-0 flex-1 border-0 bg-transparent font-mono text-2xl font-bold outline-none" @input="onAmountInput">
          <span class="font-mono text-[15px] font-bold text-[var(--text-faint)]">FCFA</span>
        </span>
      </label>
      <div class="mt-2.5 flex gap-2">
        <button v-for="p in PRESETS" :key="p" type="button" class="min-h-11 flex-1 rounded-pill border bg-white font-mono text-[14px] font-bold transition-colors" :class="amountNum === p ? 'border-green-600 text-green-700' : 'border-[var(--border-default)] hover:border-green-600'" @click="amount = String(p)">{{ formatFcfaShort(p) }}</button>
      </div>
      <p class="mb-0 mt-2.5 text-[14px] text-[var(--text-faint)]">{{ purpose ?? 'Crédité sur votre portefeuille dès la confirmation.' }}</p>
      <WalletMomoPicker
        v-model:gateway-id="momo.selectedGatewayId"
        v-model:phone="momo.phone"
        class="mt-4.5"
        :gateways="momo.gateways"
        :state="momo.gatewaysState"
        :needs-phone="momo.needsPhone"
        @reload="momo.loadGateways()"
      />
      <p v-if="amountError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg">{{ amountError }}</p>
    </template>

    <div v-else-if="momo.step === 'done'" class="py-1 text-center">
      <div class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-600 text-white"><Check class="h-7 w-7" :stroke-width="2.4" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold"><span class="font-mono">{{ formatFcfa(momo.amount) }}</span> crédités sur votre portefeuille</p>
      <p v-if="wallet.state.value === 'success'" class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
        Nouveau solde : <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(wallet.balanceTotal.value) }}</span>.
      </p>
    </div>

    <WalletMomoWaiting
      v-else
      :step="momo.step"
      :result="momo.result"
      :amount="momo.amount"
      :error-message="momo.errorMessage"
      :popup-blocked="momo.popupBlocked"
      :checking="momo.checking"
      @check-again="checkAgain()"
    />

    <template #footer>
      <div v-if="momo.step === 'idle'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Annuler</CoreButton>
        <CoreButton full-width :disabled="!!amountError || !amountNum || momo.gatewaysState !== 'ready'" @click="submit">{{ amountNum ? `Recharger ${formatFcfaShort(amountNum)}` : 'Recharger' }}</CoreButton>
      </div>
      <div v-else-if="momo.step === 'error' || momo.step === 'timeout'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
        <CoreButton v-if="momo.step === 'error'" full-width @click="momo.reset()">Choisir à nouveau</CoreButton>
      </div>
      <CoreButton v-else-if="momo.step === 'done'" full-width @click="close">{{ doneLabel ?? 'Terminé' }}</CoreButton>
    </template>
  </CoreModal>
</template>
