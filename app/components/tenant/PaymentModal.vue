<script setup lang="ts">
import { Check } from '@lucide/vue'
import { invoiceView, nextPayableInvoice } from '~/utils/leases'
import { applyMoneyInput, formatMoneyInput } from '~/utils/moneyInput'
import { frDate } from '~/utils/dates'

const { open, mode, invoiceId, closePay } = usePaymentModal()
const { activeLease, reload: reloadLeases } = useTenantLeases()
const walletApi = useWalletApi()
const wallet = useTenantWallet()
const doc = useOpenDocument()

function formatDay(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Facture choisie dans l'échéancier, sinon la plus ancienne encore due — avant : la première non payée dans l'ordre de l'API, soit la plus récente. */
const invoiceToPay = computed(() => {
  const invoices = activeLease.value?.invoices ?? []
  const picked = invoiceId.value ? invoices.find(i => i.id === invoiceId.value && i.status !== 'paid') : null
  return picked ?? nextPayableInvoice(invoices)
})
const rentAmount = computed(() => Number(invoiceToPay.value?.amount ?? 0))

/* ---- Après un loyer payé : ce qui reste dû, recalculé sur le bail rechargé ---- */
const paidInvoiceId = ref<string | null>(null)
const paidAmount = ref(0)
const remainingInvoices = computed(() => (activeLease.value?.invoices ?? []).filter(i => invoiceView(i).payable))
const nextInvoice = computed(() => nextPayableInvoice(activeLease.value?.invoices))

/**
 * Loyer en un bouton (#6) : portefeuille d'abord, Mobile Money pour le reste, puis `pay-rent`.
 * L'échéance est figée au moment du règlement : après rechargement du bail, `invoiceToPay` passe à la suivante.
 */
const pay = reactive(useTenantPayFlow({
  total: rentAmount,
  description: () => {
    const inv = invoiceToPay.value
    return [`Loyer du ${inv ? formatDay(inv.due_date) : ''}`, activeLease.value?.unit?.name].filter(Boolean).join(' — ')
  },
  settle: async () => {
    const invoice = invoiceToPay.value
    const lease = activeLease.value
    if (!invoice || !lease) throw new Error('Aucune échéance à payer.')
    await walletApi.payRent(invoice.id, lease.id)
    paidInvoiceId.value = invoice.id
    paidAmount.value = Number(invoice.amount)
    await Promise.allSettled([reloadLeases(), wallet.reload()])
  },
  wasSettled: async () => {
    const invoice = invoiceToPay.value
    await Promise.allSettled([reloadLeases(), wallet.reload()])
    const fresh = invoice && activeLease.value?.invoices?.find(i => i.id === invoice.id)
    if (!invoice || fresh?.status !== 'paid') return false
    paidInvoiceId.value = invoice.id
    paidAmount.value = Number(invoice.amount)
    return true
  },
  failureText: 'Le paiement du loyer a échoué.'
}))
/** L'argent Mobile Money est arrivé sur le portefeuille : un échec de règlement ne doit jamais faire repayer. */
const momoArrived = computed(() => pay.momo.step === 'done')

/* ---- Recharge volontaire du portefeuille (bouton « Recharger ») ---- */
const amount = ref('')
const amountNum = computed(() => Number(amount.value) || 0)
const rechargeError = computed(() => (amount.value ? pay.momo.validate(amountNum.value) : null))
const RECHARGE_PRESETS = [25000, 50000, 100000]
function onAmountInput(e: Event) {
  amount.value = applyMoneyInput(e)
}
async function submitRecharge() {
  if (rechargeError.value || !amountNum.value) return
  const outcome = await pay.momo.pay(amountNum.value, 'Recharge du portefeuille Ekaaro')
  if (outcome === 'done') pay.wallet.reload()
}
async function checkRechargeAgain() {
  if (await pay.momo.checkAgain()) pay.wallet.reload()
}

watch(open, (v) => {
  if (!v) {
    pay.momo.cancel()
    return
  }
  paidInvoiceId.value = null
  amount.value = ''
  pay.backToForm()
  if (mode.value === 'recharge' && pay.momo.gatewaysState !== 'ready') pay.momo.loadGateways()
})

function close() {
  pay.momo.cancel()
  closePay()
}

function payNext() {
  if (!nextInvoice.value) return
  invoiceId.value = nextInvoice.value.id
  paidInvoiceId.value = null
  pay.backToForm()
}

const docError = ref('')
async function openReceipt() {
  if (!paidInvoiceId.value) return
  docError.value = (await doc.open(paidInvoiceId.value, `/leases/invoice/${paidInvoiceId.value}/pdf`)) ?? ''
}

/** Ne pas perdre un paiement en cours ni une recharge entamée sur un clic à côté. */
const dirty = computed(() => pay.busy || (mode.value === 'recharge' && pay.momo.step === 'idle' && !!amount.value))

const title = computed(() => {
  if (mode.value === 'loyer') return pay.step === 'done' ? 'Loyer payé' : 'Payer mon loyer'
  return pay.momo.step === 'done' ? 'Recharge effectuée' : 'Recharger mon portefeuille'
})
</script>

<template>
  <CoreModal help="paiement" :open="open" :title="title" width="460px" :dirty="dirty" @close="close">
    <!-- ===== Loyer ===== -->
    <template v-if="mode === 'loyer'">
      <template v-if="pay.step === 'form'">
        <p v-if="!invoiceToPay" class="m-0 rounded-md border border-dashed border-[var(--border-default)] px-4 py-6 text-center text-[15px] text-[var(--text-muted)]">Aucune échéance en attente sur ce bail : votre échéancier est à jour.</p>
        <template v-else>
          <div class="rounded-lg border border-[var(--border-subtle)] bg-white p-4">
            <p class="m-0 text-[15px] text-[var(--text-muted)]">Loyer du <span class="font-mono">{{ formatDay(invoiceToPay.due_date) }}</span><template v-if="activeLease?.unit?.name"> · {{ activeLease.unit.name }}</template></p>
            <p class="mb-0 mt-1.5 font-mono text-[28px] font-bold tracking-[-.02em] text-green-900">{{ formatFcfa(rentAmount) }}</p>
          </div>
          <p v-if="pay.wallet.state === 'error'" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg">
            Solde indisponible. <button type="button" class="font-bold underline" @click="pay.wallet.reload()">Réessayer</button>
          </p>
          <WalletInconsistencyNote compact />
          <template v-if="pay.walletReady">
            <p v-if="!pay.needsMomo" class="mb-0 mt-3 text-[15px] leading-[1.55] text-[var(--text-muted)]">
              Pris sur votre portefeuille Ekaaro : il vous restera <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(pay.wallet.spendable - rentAmount) }}</span>.
            </p>
            <template v-else>
              <p v-if="pay.split.fromWallet > 0" class="mb-0 mt-3 rounded-md border border-info-border bg-info-bg px-3.5 py-2.5 text-[15px] leading-[1.5] text-info-fg-deep">
                <span class="font-mono font-bold">{{ formatFcfa(pay.split.fromWallet) }}</span> déjà sur votre portefeuille Ekaaro sont utilisés. Reste à payer : <span class="font-mono font-bold">{{ formatFcfa(pay.split.toCharge) }}</span>.
              </p>
              <WalletMomoPicker
                v-model:gateway-id="pay.momo.selectedGatewayId"
                v-model:phone="pay.momo.phone"
                class="mt-4"
                :gateways="pay.momo.gateways"
                :state="pay.momo.gatewaysState"
                :needs-phone="pay.momo.needsPhone"
                @reload="pay.momo.loadGateways()"
              />
              <p v-if="pay.split.leftOver > 0" class="mb-0 mt-3 text-[14px] text-[var(--text-muted)]">Le minimum Mobile Money est de 500 FCFA : les <span class="font-mono">{{ formatFcfa(pay.split.leftOver) }}</span> en plus restent sur votre portefeuille.</p>
              <p v-if="pay.shownMomoError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ pay.shownMomoError }}</p>
            </template>
          </template>
        </template>
      </template>

      <WalletMomoWaiting
        v-else-if="pay.step === 'momo'"
        :step="pay.momo.step"
        :result="pay.momo.result"
        :amount="pay.momo.amount"
        :error-message="pay.momo.errorMessage"
        :popup-blocked="pay.momo.popupBlocked"
        :checking="pay.momo.checking"
        @check-again="pay.checkAgain()"
      />

      <div v-else-if="pay.step === 'settling'" class="py-1 text-center">
        <div class="mx-auto h-14 w-14 animate-[im-spin_.9s_linear_infinite] rounded-pill border-[3px] border-green-100" style="border-top-color: var(--color-green-600)" />
        <p class="mb-0 mt-4 text-[18px] font-bold">{{ momoArrived ? 'Paiement reçu, règlement du loyer…' : 'Paiement du loyer…' }}</p>
      </div>

      <div v-else-if="pay.step === 'settle-failed'" class="py-1 text-center">
        <p class="m-0 text-[18px] font-bold">Le loyer n'est pas encore réglé</p>
        <p v-if="momoArrived" class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[15px] leading-[1.6] text-[var(--text-muted)]">
          Votre paiement Mobile Money est bien arrivé sur votre portefeuille Ekaaro. Ne repayez pas : appuyez sur «&nbsp;Réessayer&nbsp;», l'argent déjà reçu servira.
        </p>
        <p class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[14px] font-semibold text-danger-fg">{{ pay.error }}</p>
      </div>

      <div v-else class="py-1 text-center">
        <div class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-600 text-white"><Check class="h-7 w-7" :stroke-width="2.4" /></div>
        <p class="mb-0 mt-4 text-[18px] font-bold">Loyer de <span class="font-mono">{{ formatFcfa(paidAmount) }}</span> payé</p>
        <p v-if="remainingInvoices.length" class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
          Il reste {{ remainingInvoices.length }} échéance{{ remainingInvoices.length > 1 ? 's' : '' }} à régler sur ce bail.
        </p>
        <p v-else class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">Votre échéancier est à jour. La quittance de ce loyer est disponible.</p>
        <p v-if="docError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ docError }}</p>
      </div>
    </template>

    <!-- ===== Recharge volontaire ===== -->
    <template v-else>
      <template v-if="pay.momo.step === 'idle'">
        <label class="block">
          <span class="mb-[7px] block text-[14px] font-bold">Montant à recharger</span>
          <span class="flex items-baseline gap-2 rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-[15px] py-3">
            <input :value="formatMoneyInput(amount)" inputmode="numeric" placeholder="0" aria-label="Montant à recharger" class="min-w-0 flex-1 border-0 bg-transparent font-mono text-2xl font-bold outline-none" @input="onAmountInput">
            <span class="font-mono text-[15px] font-bold text-[var(--text-faint)]">FCFA</span>
          </span>
        </label>
        <div class="mt-2.5 flex gap-2">
          <button v-for="p in RECHARGE_PRESETS" :key="p" type="button" class="min-h-11 flex-1 rounded-pill border bg-white font-mono text-[14px] font-bold transition-colors" :class="amountNum === p ? 'border-green-600 text-green-700' : 'border-[var(--border-default)] hover:border-green-600'" @click="amount = String(p)">{{ formatFcfaShort(p) }}</button>
        </div>
        <!-- La recharge alimente directement la tirelire (RecordTransaction type SAVING côté API, pas une étape séparée). -->
        <p class="mb-0 mt-2.5 text-[14px] text-[var(--text-faint)]">Crédité sur votre portefeuille dès la confirmation : il paiera un loyer ou un séjour.</p>
        <WalletMomoPicker
          v-model:gateway-id="pay.momo.selectedGatewayId"
          v-model:phone="pay.momo.phone"
          class="mt-4.5"
          :gateways="pay.momo.gateways"
          :state="pay.momo.gatewaysState"
          :needs-phone="pay.momo.needsPhone"
          @reload="pay.momo.loadGateways()"
        />
        <p v-if="rechargeError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg">{{ rechargeError }}</p>
      </template>

      <div v-else-if="pay.momo.step === 'done'" class="py-1 text-center">
        <div class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-600 text-white"><Check class="h-7 w-7" :stroke-width="2.4" /></div>
        <p class="mb-0 mt-4 text-[18px] font-bold"><span class="font-mono">{{ formatFcfa(pay.momo.amount) }}</span> crédités sur votre portefeuille</p>
        <p v-if="pay.wallet.state === 'success'" class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
          Disponible pour un loyer ou un séjour : <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(pay.wallet.spendable) }}</span>.
        </p>
      </div>

      <WalletMomoWaiting
        v-else
        :step="pay.momo.step"
        :result="pay.momo.result"
        :amount="pay.momo.amount"
        :error-message="pay.momo.errorMessage"
        :popup-blocked="pay.momo.popupBlocked"
        :checking="pay.momo.checking"
        @check-again="checkRechargeAgain()"
      />
    </template>

    <template #footer>
      <!-- Loyer -->
      <template v-if="mode === 'loyer'">
        <div v-if="pay.step === 'form'" class="flex gap-2.5">
          <CoreButton tone="secondary" full-width @click="close">Annuler</CoreButton>
          <CoreButton v-if="invoiceToPay" full-width :disabled="!pay.canPay" @click="pay.start()">
            {{ pay.ctaLabel }}
          </CoreButton>
        </div>
        <div v-else-if="pay.step === 'momo' && (pay.momo.step === 'error' || pay.momo.step === 'timeout')" class="flex gap-2.5">
          <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
          <CoreButton v-if="pay.momo.step === 'error'" full-width @click="pay.backToForm()">Choisir à nouveau</CoreButton>
        </div>
        <div v-else-if="pay.step === 'settle-failed'" class="flex gap-2.5">
          <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
          <CoreButton full-width @click="pay.settleNow()">Réessayer</CoreButton>
        </div>
        <div v-else-if="pay.step === 'done'" class="flex flex-wrap gap-2.5">
          <template v-if="nextInvoice">
            <CoreButton tone="secondary" class="flex-1" @click="close">Plus tard</CoreButton>
            <CoreButton class="flex-1" @click="payNext">Payer la suivante · {{ formatFcfaShort(Number(nextInvoice.amount)) }}</CoreButton>
          </template>
          <template v-else>
            <CoreButton tone="secondary" class="flex-1" :disabled="doc.loadingKey.value === paidInvoiceId" @click="openReceipt">{{ doc.loadingKey.value === paidInvoiceId ? 'Préparation…' : 'Ouvrir la quittance' }}</CoreButton>
            <CoreButton class="flex-1" @click="close">Terminé</CoreButton>
          </template>
        </div>
      </template>

      <!-- Recharge -->
      <template v-else>
        <div v-if="pay.momo.step === 'idle'" class="flex gap-2.5">
          <CoreButton tone="secondary" full-width @click="close">Annuler</CoreButton>
          <CoreButton full-width :disabled="!!rechargeError || !amountNum || pay.momo.gatewaysState !== 'ready'" @click="submitRecharge">{{ amountNum ? `Recharger ${formatFcfaShort(amountNum)}` : 'Recharger' }}</CoreButton>
        </div>
        <div v-else-if="pay.momo.step === 'error' || pay.momo.step === 'timeout'" class="flex gap-2.5">
          <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
          <CoreButton v-if="pay.momo.step === 'error'" full-width @click="pay.momo.reset()">Choisir à nouveau</CoreButton>
        </div>
        <CoreButton v-else-if="pay.momo.step === 'done'" full-width @click="close">Terminé</CoreButton>
      </template>
    </template>
  </CoreModal>
</template>
