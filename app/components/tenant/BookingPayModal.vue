<script setup lang="ts">
import { Check, Lock } from '@lucide/vue'
import type { BookingSummary } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { deriveHoldCountdown } from '~/utils/bookingHold'
import { frDate } from '~/utils/dates'
import { stageAllows, verificationGateCopy, verificationLink } from '~/utils/kycStatus'

const props = defineProps<{ booking: BookingSummary }>()
/** `paid` seulement sur un vrai paiement ; `changed` quand la réservation n'est plus payable (dates prises → annulée par l'API, ou délai dépassé). */
const emit = defineEmits<{ close: []; paid: []; changed: [] }>()

const route = useRoute()
const bookingsApi = useBookingsApi()

/**
 * Payer un séjour demande une pièce d'identité déposée, même pas encore validée : l'équipe Ekaaro
 * la vérifie avant l'arrivée (décision produit du 21/12/2026, BACKEND-ISSUES #105 ; l'API ne le
 * contrôle pas encore). Au retour du parcours, « Mes séjours » rouvre ce paiement (`?booking=`),
 * d'où qu'on soit parti.
 */
const { stage } = useVerification()
const currentUser = useAuthUser()
const verification = computed(() => (!currentUser.value || stageAllows(stage.value, 'deposited') ? null : verificationGateCopy(stage.value, 'payer ce séjour', 'deposited')))
const verificationTarget = computed(() => verificationLink(`/locataire/reservations?booking=${props.booking.id}`))

const promoCode = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const preview = ref<{ applied: boolean; discount_amount: number; final_price: number } | null>(null)
/** Refus définitifs du paiement : on ne propose plus « Payer », mais une sortie utile. */
const blocking = ref<'taken' | 'expired' | null>(null)

/* ---- Compte à rebours du hold de 15 min, toujours visible dans la fenêtre ---- */
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = new Date() }, 5000) })
onUnmounted(() => { if (timer) clearInterval(timer) })
const hold = computed(() => deriveHoldCountdown(props.booking.expires_at, now.value))

async function runPreview() {
  previewLoading.value = true
  previewError.value = ''
  try {
    preview.value = await bookingsApi.previewPromo(props.booking.id, promoCode.value.trim() || undefined)
  } catch (e) {
    preview.value = null
    previewError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Code promo invalide.') : 'Code promo invalide.'
  } finally {
    previewLoading.value = false
  }
}

const displayTotal = computed(() => preview.value?.final_price ?? Number(props.booking.total_price))
const retentionPct = computed(() => Number(props.booking.unit?.booking_retention_percentage ?? 0))

/**
 * Séjour en un bouton (#6) : portefeuille d'abord, Mobile Money pour le reste, puis `POST /bookings/:id/pay`.
 * Avant : recharger dans un autre onglet, revenir, « J'ai rechargé », pendant que les 15 minutes couraient.
 */
const pay = reactive(useTenantPayFlow({
  total: displayTotal,
  description: () => `Séjour ${props.booking.unit?.name ?? ''} du ${shortDay(props.booking.check_in)} au ${shortDay(props.booking.check_out)}`.replace(/\s+/g, ' '),
  settle: async () => {
    try {
      await bookingsApi.pay(props.booking.id, preview.value?.applied ? promoCode.value.trim() : undefined)
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 409) blocking.value = 'taken'
      else if (e instanceof ApiRequestError && /expiré/.test(e.mapped.bannerMessage ?? '')) blocking.value = 'expired'
      throw e
    }
  },
  failureText: 'Le paiement a échoué.'
}))
onMounted(() => { pay.wallet.reload() })
watch(() => pay.step, (s) => { if (s === 'done') pay.wallet.reload() })
/** L'argent Mobile Money est arrivé sur le portefeuille : un échec de règlement ne doit jamais faire repayer. */
const momoArrived = computed(() => pay.momo.step === 'done')
const canStart = computed(() => pay.canPay && !blocking.value && !hold.value?.expired && !verification.value)

const listingLink = computed(() => props.booking.unit?.property_id ? `/biens/${props.booking.unit.property_id}` : '/recherche?mode=nuit')
/** Depuis « Mes séjours », la page bascule elle-même sur le séjour : le lien serait redondant. */
const onReservationsPage = computed(() => route.path.startsWith('/locataire/reservations'))

function shortDay(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { day: 'numeric', month: 'short' })
}

function close() {
  pay.momo.cancel()
  if (pay.step === 'done') emit('paid')
  else if (blocking.value) emit('changed')
  emit('close')
}
</script>

<template>
  <CoreModal help="paiement" :open="true" :title="pay.step === 'done' ? 'Séjour confirmé' : 'Payer mon séjour'" width="460px" :dirty="pay.busy || (pay.step === 'form' && !!promoCode.trim())" @close="close">
    <template v-if="pay.step === 'form'">
      <p class="m-0 text-[15px] text-[var(--text-muted)]">
        {{ booking.unit?.name ?? 'Logement' }} · <span class="font-mono">{{ shortDay(booking.check_in) }} – {{ shortDay(booking.check_out) }}</span> · {{ booking.nights }} nuit{{ booking.nights > 1 ? 's' : '' }}
      </p>
      <p v-if="hold && !hold.expired && !blocking" class="mb-0 mt-2.5 inline-flex items-center gap-2 rounded-pill bg-danger-bg px-3 py-1.5 text-[13px] font-bold text-danger-fg">
        <span class="h-[7px] w-[7px] animate-[im-pulse_1.2s_infinite] rounded-pill bg-danger-fg" />Dates gardées encore <span class="font-mono">{{ hold.minutesRemaining }}</span> min
      </p>
      <p v-else-if="hold?.expired && !blocking" class="mb-0 mt-2.5 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg">
        Le délai de 15 minutes est dépassé : les dates ont été libérées. <NuxtLink :to="listingLink" class="underline">Réserver à nouveau</NuxtLink>
      </p>

      <LayoutVerificationRequired v-if="verification && !blocking && !hold?.expired" class="mt-4" :stage="stage" :title="verification.title" :text="verification.text" />
      <template v-else-if="!blocking">
        <div class="mt-4 flex gap-2">
          <input
            v-model="promoCode"
            placeholder="Code promo (facultatif)"
            aria-label="Code promo"
            class="h-11 min-w-0 flex-1 rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold outline-none"
            @keyup.enter="runPreview"
          >
          <CoreButton size="sm" tone="secondary" :disabled="previewLoading || !promoCode.trim()" @click="runPreview">{{ previewLoading ? '…' : 'Appliquer' }}</CoreButton>
        </div>
        <p v-if="previewError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ previewError }}</p>
        <p v-else-if="preview && !preview.applied && promoCode" class="mb-0 mt-2 text-[14px] text-[var(--text-muted)]">Ce code n'apporte pas de réduction sur ce séjour.</p>
        <p v-else-if="preview?.applied" class="mb-0 mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold text-ok-fg"><Check class="h-3.5 w-3.5" :stroke-width="2.2" />Code appliqué</p>

        <div class="mt-4 rounded-lg border border-[var(--border-subtle)] bg-white px-4.5 py-3.5">
          <DataMoneyLine label="Séjour" :value="formatFcfa(Number(booking.total_price))" />
          <DataMoneyLine v-if="preview?.applied" label="Réduction" :value="`-${formatFcfa(preview.discount_amount)}`" tone="credit" />
          <DataMoneyLine label="Total à payer" :value="formatFcfa(displayTotal)" total />
        </div>
        <p v-if="pay.wallet.state === 'error'" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">
          Votre solde n'a pas pu être lu. <button type="button" class="font-bold underline" @click="pay.wallet.reload()">Réessayer</button>
        </p>
        <WalletInconsistencyNote compact />

        <template v-if="pay.walletReady">
          <p v-if="!pay.needsMomo" class="mb-0 mt-3 text-[15px] leading-[1.55] text-[var(--text-muted)]">
            Pris sur votre portefeuille Ekaaro : il vous restera <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(pay.wallet.spendable - displayTotal) }}</span>.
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

        <p v-if="retentionPct > 0" class="mb-0 mt-3 flex items-start gap-2 text-[14px] leading-[1.5] text-[var(--text-muted)]">
          <Lock class="mt-0.5 h-3.5 w-3.5 flex-none text-clay-700" :stroke-width="1.9" />
          <span><span class="font-mono">{{ retentionPct }} %</span> du montant est retenu par Ekaaro jusqu'à votre départ, puis versé au propriétaire<template v-if="booking.unit?.requires_booking_inventory"> après l'état des lieux d'arrivée</template>.</span>
        </p>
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
      <p class="mb-0 mt-4 text-[18px] font-bold">{{ momoArrived ? 'Paiement reçu, confirmation du séjour…' : 'Paiement du séjour…' }}</p>
    </div>

    <div v-else-if="pay.step === 'settle-failed'" class="py-1 text-center">
      <p class="m-0 text-[18px] font-bold">{{ blocking ? 'Ce séjour ne peut plus être payé' : 'Le séjour n\'est pas encore payé' }}</p>
      <p class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[14px] font-semibold text-danger-fg">{{ pay.error }}</p>
      <p v-if="momoArrived" class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[15px] leading-[1.6] text-[var(--text-muted)]">
        <template v-if="blocking">Votre paiement Mobile Money est bien arrivé sur votre portefeuille Ekaaro : il servira pour une autre réservation, ou vous pouvez le retirer.</template>
        <template v-else>Votre paiement Mobile Money est bien arrivé sur votre portefeuille Ekaaro. Ne repayez pas : appuyez sur «&nbsp;Réessayer&nbsp;», l'argent déjà reçu servira.</template>
      </p>
      <NuxtLink v-if="blocking" :to="listingLink" class="mt-3 inline-block text-[15px] font-bold text-green-700 underline">{{ blocking === 'taken' ? 'Choisir d\'autres dates' : 'Réserver à nouveau' }}</NuxtLink>
    </div>

    <div v-else class="py-1 text-center">
      <div class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-600 text-white"><Check class="h-7 w-7" :stroke-width="2.4" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold"><span class="font-mono">{{ formatFcfa(displayTotal) }}</span> payés</p>
      <p class="mx-auto mb-0 mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
        Séjour du <span class="font-mono">{{ shortDay(booking.check_in) }}</span> au <span class="font-mono">{{ shortDay(booking.check_out) }}</span> confirmé. Le propriétaire est prévenu ; le reçu est dans «&nbsp;Mes séjours&nbsp;».
      </p>
    </div>

    <template #footer>
      <div v-if="pay.step === 'form'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">{{ blocking || hold?.expired ? 'Fermer' : 'Plus tard' }}</CoreButton>
        <NuxtLink v-if="verification && !blocking && !hold?.expired" :to="verificationTarget" class="flex w-full items-center justify-center rounded-md bg-[image:var(--action-primary)] px-4 text-center text-[15px] font-bold text-white shadow-action" @click="close">{{ verification.cta }}</NuxtLink>
        <CoreButton v-else-if="!blocking && !hold?.expired" full-width :disabled="!canStart" @click="pay.start()">
          {{ pay.ctaLabel }}
        </CoreButton>
      </div>
      <div v-else-if="pay.step === 'momo' && (pay.momo.step === 'error' || pay.momo.step === 'timeout')" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
        <CoreButton v-if="pay.momo.step === 'error'" full-width @click="pay.backToForm()">Choisir à nouveau</CoreButton>
      </div>
      <div v-else-if="pay.step === 'settle-failed'" class="flex gap-2.5">
        <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
        <CoreButton v-if="!blocking" full-width @click="pay.settleNow()">Réessayer</CoreButton>
      </div>
      <div v-else-if="pay.step === 'done'" class="flex gap-2.5">
        <template v-if="onReservationsPage">
          <CoreButton full-width @click="close">Voir mon séjour</CoreButton>
        </template>
        <template v-else>
          <CoreButton tone="secondary" full-width @click="close">Fermer</CoreButton>
          <NuxtLink :to="`/locataire/reservations?booking=${booking.id}`" class="flex w-full items-center justify-center rounded-md bg-[image:var(--action-primary)] px-4 text-[15px] font-bold text-white shadow-action" @click="close">Mes séjours</NuxtLink>
        </template>
      </div>
    </template>
  </CoreModal>
</template>
