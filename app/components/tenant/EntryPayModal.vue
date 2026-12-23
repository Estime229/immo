<script setup lang="ts">
import { Check } from '@lucide/vue'
import type { LeaseSummary } from '~/types/tenant'
import { entryBreakdown, leasePhase } from '~/utils/leases'

/**
 * Payer la caution et l'avance : portefeuille d'abord, Mobile Money pour le reste (#6), comme le loyer
 * et le séjour. Le bail et le montant sont figés à l'ouverture : la liste est relue après le paiement.
 */
const props = defineProps<{ lease: LeaseSummary }>()
const emit = defineEmits<{ close: [] }>()
const lease = props.lease
const entry = entryBreakdown(lease)

const leasesApi = useLeasesApi()
const { leases, reload } = useTenantLeases()
const leaseFlash = useLeaseFlash()
const edlLink = `/locataire/edl?lease=${lease.id}`

async function refresh() {
  await Promise.allSettled([reload(), pay.wallet.reload()])
}
function announce() {
  leaseFlash.value = {
    leaseId: lease.id,
    text: `Caution et avance payées : ${formatFcfa(entry.total)}. Votre bail est actif.`,
    next: { label: "Prochaine étape : l'état des lieux d'entrée", to: edlLink }
  }
}
const pay = reactive(useTenantPayFlow({
  total: entry.total,
  description: () => ['Caution et avance', lease.unit?.name].filter(Boolean).join(' — '),
  settle: async () => {
    await leasesApi.payEntry(lease.id)
    await refresh()
    announce()
  },
  wasSettled: async () => {
    await refresh()
    const fresh = leases.value.find(l => l.id === lease.id)
    if (!fresh || leasePhase(fresh) === 'awaiting_entry') return false
    announce()
    return true
  },
  failureText: "Le paiement de la caution et de l'avance a échoué."
}))
onMounted(() => { pay.wallet.reload() })
/** L'argent Mobile Money est arrivé sur le portefeuille : un échec de règlement ne doit jamais faire repayer. */
const momoArrived = computed(() => pay.momo.step === 'done')

function close() {
  pay.momo.cancel()
  emit('close')
}
</script>

<template>
  <CoreModal help="paiement" open :title="pay.step === 'done' ? 'Bail actif' : 'Payer la caution et l\'avance'" width="460px" :dirty="pay.busy" @close="close">
    <template v-if="pay.step === 'form'">
      <p class="m-0 text-[15px] text-[var(--text-muted)]">Le bail devient actif dès ce paiement. La caution est gardée par Ekaaro pendant tout le bail.</p>
      <div class="mt-4 rounded-lg border border-[var(--border-subtle)] bg-white px-4.5 py-3.5">
        <DataMoneyLine label="Caution" :value="formatFcfa(entry.deposit)" />
        <DataMoneyLine v-if="entry.advance" label="Avance sur loyer" :value="formatFcfa(entry.advance)" />
        <DataMoneyLine v-if="entry.prepaid" label="Loyers payés d'avance" :value="formatFcfa(entry.prepaid)" />
        <DataMoneyLine label="Total à payer" :value="formatFcfa(entry.total)" total />
      </div>
      <p v-if="pay.wallet.state === 'error'" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">
        Votre solde n'a pas pu être lu. <button type="button" class="font-bold underline" @click="pay.wallet.reload()">Réessayer</button>
      </p>
      <WalletInconsistencyNote compact />

      <template v-if="pay.walletReady">
        <p v-if="!pay.needsMomo" class="mb-0 mt-3 text-[15px] leading-[1.55] text-[var(--text-muted)]">
          Pris sur votre portefeuille Ekaaro : il vous restera <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(pay.wallet.spendable - entry.total) }}</span>.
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
      <p class="mb-0 mt-4 text-[18px] font-bold">{{ momoArrived ? 'Paiement reçu, activation du bail…' : 'Paiement en cours…' }}</p>
    </div>

    <div v-else-if="pay.step === 'settle-failed'" class="py-1 text-center">
      <p class="m-0 text-[18px] font-bold">Le bail n'est pas encore actif</p>
      <p class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[14px] font-semibold text-danger-fg" role="alert">{{ pay.error }}</p>
      <p v-if="momoArrived" class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[15px] leading-[1.6] text-[var(--text-muted)]">Votre paiement Mobile Money est bien arrivé sur votre portefeuille Ekaaro. Ne repayez pas : appuyez sur «&nbsp;Réessayer&nbsp;», l'argent déjà reçu servira.</p>
    </div>

    <div v-else class="py-1 text-center">
      <div class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-600 text-white"><Check class="h-7 w-7" :stroke-width="2.4" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold"><span class="font-mono">{{ formatFcfa(entry.total) }}</span> payés</p>
      <p class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">Votre bail est actif. Prochaine étape : l'état des lieux d'entrée, à la remise des clés.</p>
    </div>

    <template #footer>
      <div v-if="pay.step === 'form'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Plus tard</CoreButton>
        <CoreButton full-width :disabled="!pay.canPay" @click="pay.start()">{{ pay.ctaLabel }}</CoreButton>
      </div>
      <div v-else-if="pay.step === 'momo' && (pay.momo.step === 'error' || pay.momo.step === 'timeout')" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
        <CoreButton v-if="pay.momo.step === 'error'" full-width @click="pay.backToForm()">Choisir à nouveau</CoreButton>
      </div>
      <div v-else-if="pay.step === 'settle-failed'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
        <CoreButton full-width @click="pay.settleNow()">Réessayer</CoreButton>
      </div>
      <CoreButton v-else-if="pay.step === 'done'" full-width @click="close">Voir ma location</CoreButton>
    </template>
  </CoreModal>
</template>
