<script setup lang="ts">
import { ArrowLeft, CalendarDays, CalendarPlus, ClipboardCheck, House, MessageCircle, Receipt, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { BookingActionResult, BookingSummary } from '~/types/tenant'
import { bookingPhase, canExtend } from '~/utils/bookings'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const route = useRoute()
const router = useRouter()
const id = String(route.params.id)
const bookingsApi = useBookingsApi()
const messagingApi = useMessagingApi()
const doc = useOpenDocument()
const { item: booking, state, error, now, load, setError } = useItemDetail(id, bookingsApi.fetchMine)

const phase = computed(() => (booking.value ? bookingPhase(booking.value, now.value) : null))
const paid = computed(() => booking.value?.status === 'confirmed')
const discount = computed(() => Number(booking.value?.discount_amount ?? 0))
const total = computed(() => Number(booking.value?.total_price ?? 0) - discount.value)
const retained = computed(() => Number(booking.value?.retained_amount ?? 0))
function formatDate(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })
}

/* ---- Fenêtres : payer (ce séjour ou la prolongation qu'on vient de créer), prolonger, annuler ---- */
const paying = ref<BookingSummary | null>(null)
const extending = ref(false)
const cancelling = ref(false)
const releasing = ref(false)
const flash = ref('')
const busy = ref(false)

onMounted(async () => {
  useLandlordReservationsBadge().markAllSeen()
  await load()
  // `?pay=1` (« Payer » de l'accueil ou de « Mes démarches ») : la fenêtre de paiement s'ouvre tout de suite.
  if (route.query.pay === '1') {
    if (phase.value === 'hold') paying.value = booking.value
    router.replace({ query: { ...route.query, pay: undefined } })
  }
})

async function onPaid() {
  const segment = paying.value
  paying.value = null
  if (segment && segment.id !== id) {
    await navigateTo(`/locataire/reservations/${segment.id}`)
    return
  }
  await load()
  flash.value = `Séjour confirmé : ${formatFcfa(total.value)} débités de votre solde.`
}
function onPayChanged() {
  paying.value = null
  load()
}
function onExtendPay(segment: BookingSummary) {
  extending.value = false
  paying.value = segment
}
function onExtended() {
  extending.value = false
  load()
}
async function release() {
  busy.value = true
  error.value = ''
  try {
    await bookingsApi.cancel(id)
    flash.value = 'Séjour annulé : les dates sont libérées, rien n\'a été débité.'
  } catch (e) {
    setError(e, 'Annulation impossible.')
  }
  await load()
  releasing.value = false
  busy.value = false
}
async function onCancelled(r: BookingActionResult) {
  cancelling.value = false
  const kept = r.refund?.host_kept_amount ?? 0
  flash.value = `Séjour annulé : ${formatFcfa(r.refund?.refunded_amount ?? 0)} remboursés sur votre portefeuille${kept > 0 ? ` (la première nuit, ${formatFcfa(kept)}, reste au propriétaire)` : ''}.`
  await load()
}

const menu = computed<ActionMenuItem[]>(() => {
  const b = booking.value
  if (!b) return []
  return [
    ...(canExtend(b, now.value) ? [{ key: 'extend', label: 'Prolonger le séjour', icon: CalendarPlus }] : []),
    ...(b.unit?.property_id ? [{ key: 'listing', label: 'Voir l\'annonce', icon: House, to: `/biens/${b.unit.property_id}` }] : []),
    ...(phase.value === 'hold' ? [{ key: 'release', label: 'Annuler ce séjour', icon: X, danger: true }] : []),
    ...(phase.value === 'upcoming' ? [{ key: 'cancel', label: 'Annuler ce séjour', icon: X, danger: true }] : [])
  ]
})
async function onMenu(key: string) {
  error.value = ''
  if (key === 'extend') extending.value = true
  else if (key === 'cancel') cancelling.value = true
  else if (key === 'release') {
    releasing.value = true
    // Sur téléphone, la question s'ouvre sous la barre d'onglets : on l'amène à l'écran.
    await nextTick()
    document.getElementById('confirm-release')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

async function openReceipt() {
  error.value = (await doc.open('receipt', `/bookings/${id}/receipt`, `/bookings/${id}/receipt`)) ?? ''
}
const canWrite = computed(() => !!booking.value?.landlord_id && ['upcoming', 'ongoing', 'past'].includes(phase.value ?? ''))
async function writeHost() {
  const b = booking.value
  if (!b?.landlord_id) return
  busy.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(b.unit_id, b.landlord_id)
    await navigateTo({ path: '/locataire/messages', query: { conversation: conv.id } })
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/locataire/reservations" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Mes séjours
    </NuxtLink>

    <DataSkeletonCard v-if="state === 'loading'" :height="240" :lines="1" />
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce séjour pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>
    <FeedbackEmptyState v-else-if="!booking" :icon="CalendarDays" title="Ce séjour est introuvable" description="Il ne fait pas partie de vos séjours, ou le lien est incomplet." />

    <div v-else class="flex flex-col gap-4.5">
      <p v-if="flash" class="m-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

      <DataColumns>
        <BookingOverview :booking="booking" side="tenant" :title="booking.unit?.name ?? 'Logement retiré de la plateforme'" :now="now">
          <p v-if="phase === 'hold'" class="mb-0 mt-4 text-[15px] text-[var(--text-secondary)]">Les dates sont gardées pour vous. Payez pour les confirmer, sinon elles se libèrent.</p>
          <p v-else-if="phase === 'hold_expired'" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">Le délai de paiement de 15 minutes est dépassé : les dates sont libérées et rien n'a été débité.</p>
          <template v-if="phase === 'hold' || canWrite || menu.length || error" #actions>
            <div class="flex items-center gap-2">
              <CoreButton v-if="phase === 'hold'" class="max-sm:flex-1" @click="paying = booking">Payer {{ formatFcfa(total) }}</CoreButton>
              <CoreButton v-else-if="canWrite" tone="secondary" class="inline-flex items-center gap-1.5" :disabled="busy" @click="writeHost"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire au propriétaire</CoreButton>
              <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="onMenu" />
            </div>
            <CoreInlineConfirm
              v-if="releasing"
              id="confirm-release"
              class="mt-3"
              tone="danger"
              message="Libérer ces dates ? Le séjour est annulé ; rien n'a été débité."
              confirm-label="Annuler le séjour"
              cancel-label="Garder"
              :loading="busy"
              @confirm="release"
              @cancel="releasing = false"
            />
            <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
          </template>
        </BookingOverview>

        <section v-if="booking.unit?.requires_booking_inventory && (phase === 'upcoming' || phase === 'ongoing')" class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="min-w-0 flex-[1_1_240px]">
            <h2 class="m-0 text-[16px] font-bold">État des lieux d'arrivée</h2>
            <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">Le propriétaire le prépare, vous le relisez et le signez.</p>
          </div>
          <NuxtLink to="/locataire/edl" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700"><ClipboardCheck class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Voir</NuxtLink>
        </section>

        <template #side>
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 mb-2.5 text-[18px] font-bold">Montant</h2>
            <DataMoneyLine label="Prix du séjour" :value="formatFcfa(Number(booking.total_price))" />
            <DataMoneyLine v-if="discount > 0" label="Réduction" :value="`− ${formatFcfa(discount)}`" tone="credit" />
            <DataMoneyLine :label="paid ? 'Payé' : phase === 'hold' ? 'À payer' : 'Total'" :value="formatFcfa(total)" total />
            <template v-if="paid">
              <p v-if="retained > 0" class="mb-0 mt-3 text-[14px] leading-[1.55] text-[var(--text-muted)]">
                <template v-if="booking.retention_released_at">{{ formatFcfa(retained) }} ont été versés au propriétaire le {{ formatDate(booking.retention_released_at) }}.</template>
                <template v-else>Dont {{ formatFcfa(retained) }} retenus par Ekaaro jusqu'à votre départ.</template>
              </p>
              <button type="button" class="mt-3.5 flex min-h-14 w-full items-center gap-3 border-t border-sand-200 pt-3.5 text-left disabled:opacity-60" :disabled="doc.loadingKey.value === 'receipt'" @click="openReceipt">
                <Receipt class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
                <span class="min-w-0 flex-1 text-[15px] font-bold">Reçu</span>
                <span class="text-[14px] font-bold text-green-700">{{ doc.loadingKey.value === 'receipt' ? 'Ouverture…' : 'Ouvrir' }}</span>
              </button>
            </template>
          </section>
        </template>
      </DataColumns>

      <BookingCancelModal v-if="cancelling" mode="tenant" :booking-id="booking.id" :check-in="booking.check_in" :check-out="booking.check_out" @close="cancelling = false" @done="onCancelled" />
      <TenantBookingExtendModal v-if="extending" :booking="booking" @close="extending = false" @extended="onExtended" @pay="onExtendPay" />
    </div>
    <TenantBookingPayModal v-if="paying" :booking="paying" @close="paying = null" @paid="onPaid" @changed="onPayChanged" />
  </div>
</template>
