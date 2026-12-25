<script setup lang="ts">
import { ArrowLeft, CalendarDays, ClipboardCheck, MessageCircle, Receipt, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { BookingActionResult } from '~/types/tenant'
import { bookingPhase, hostAmounts } from '~/utils/bookings'

definePageMeta({ layout: 'pro' })

const id = String(useRoute().params.id)
const bookingsApi = useLandlordBookingsApi()
const messagingApi = useMessagingApi()
const doc = useOpenDocument()
const { item: booking, state, error, now, load, setError } = useItemDetail(id, bookingsApi.fetchMine)
onMounted(() => {
  load()
  useLandlordReservationsBadge().markAllSeen()
})

const phase = computed(() => (booking.value ? bookingPhase(booking.value, now.value) : null))
const paid = computed(() => booking.value?.status === 'confirmed')
const amounts = computed(() => (booking.value ? hostAmounts(booking.value) : null))
const guest = computed(() => `${booking.value?.tenant?.first_name ?? ''} ${booking.value?.tenant?.last_name ?? ''}`.trim() || 'Locataire')
const canWrite = computed(() => !!phase.value && ['hold', 'upcoming', 'ongoing', 'past'].includes(phase.value))
const menu = computed<ActionMenuItem[]>(() => (phase.value === 'upcoming' || phase.value === 'ongoing' ? [{ key: 'cancel', label: 'Annuler ce séjour', icon: X, danger: true }] : []))
const needsInventory = computed(() => paid.value && !!booking.value?.unit?.requires_booking_inventory && !booking.value.retention_released_at)

const flash = ref('')
const cancelling = ref(false)
async function onCancelled(r: BookingActionResult) {
  cancelling.value = false
  flash.value = `Séjour annulé : ${formatFcfa(r.refund?.refunded_amount ?? 0)} remboursés au locataire, dates libérées.`
  await load()
}
async function openReceipt() {
  error.value = (await doc.open('receipt', `/bookings/${id}/receipt`, `/bookings/${id}/receipt`)) ?? ''
}
const contacting = ref(false)
async function writeGuest() {
  if (!booking.value) return
  contacting.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(booking.value.unit_id, booking.value.tenant_id)
    await navigateTo(`/pro/messages?conversation=${conv.id}`)
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    contacting.value = false
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/pro/reservations" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Séjours
    </NuxtLink>

    <DataSkeletonCard v-if="state === 'loading'" :height="240" :lines="1" />
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce séjour pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>
    <ProEmptyPanel v-else-if="!booking || !amounts" :icon="CalendarDays" title="Ce séjour est introuvable" text="Il ne concerne pas un de vos logements, ou le lien est incomplet." />

    <div v-else class="flex flex-col gap-4.5">
      <p v-if="flash" class="m-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

      <DataColumns>
        <BookingOverview :booking="booking" side="landlord" :title="guest" :subtitle="booking.unit?.name ?? 'Logement supprimé'" :now="now">
          <p v-if="phase === 'hold'" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">Le locataire a 15 minutes pour payer. Passé ce délai, les dates se libèrent.</p>
          <template v-if="canWrite || error" #actions>
            <div v-if="canWrite" class="flex items-center gap-2">
              <CoreButton tone="secondary" class="inline-flex items-center gap-1.5" :disabled="contacting" @click="writeGuest"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire au locataire</CoreButton>
              <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="cancelling = true" />
            </div>
            <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
          </template>
        </BookingOverview>

        <section v-if="needsInventory" class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="min-w-0 flex-[1_1_240px]">
            <h2 class="m-0 text-[16px] font-bold">État des lieux d'arrivée</h2>
            <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">Exigé pour ce logement : le montant retenu vous est versé une fois qu'il est fait.</p>
          </div>
          <NuxtLink :to="`/pro/edl?booking=${booking.id}`" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700"><ClipboardCheck class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Faire l'état des lieux</NuxtLink>
        </section>

        <template #side>
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 mb-2.5 text-[18px] font-bold">Montant</h2>
            <DataMoneyLine label="Prix du séjour" :value="formatFcfa(Number(booking.total_price))" />
            <template v-if="paid">
              <DataMoneyLine v-if="Number(booking.discount_amount ?? 0) > 0" label="Réduction" :value="`− ${formatFcfa(Number(booking.discount_amount))}`" />
              <DataMoneyLine v-if="Number(booking.reward_amount ?? 0) > 0" label="Récompense du parrain" :value="`− ${formatFcfa(Number(booking.reward_amount))}`" />
              <DataMoneyLine v-if="amounts.retained > 0 && !amounts.released" label="Retenu par Ekaaro jusqu'au départ" :value="`− ${formatFcfa(amounts.retained)}`" />
              <DataMoneyLine label="Reçu sur votre solde" :value="formatFcfa(amounts.received)" total />
              <button type="button" class="mt-3.5 flex min-h-14 w-full items-center gap-3 border-t border-sand-200 pt-3.5 text-left disabled:opacity-60" :disabled="doc.loadingKey.value === 'receipt'" @click="openReceipt">
                <Receipt class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
                <span class="min-w-0 flex-1 text-[15px] font-bold">Reçu</span>
                <span class="text-[14px] font-bold text-green-700">{{ doc.loadingKey.value === 'receipt' ? 'Ouverture…' : 'Ouvrir' }}</span>
              </button>
            </template>
            <p v-else class="mb-0 mt-2 text-[15px] text-[var(--text-muted)]">{{ phase === 'hold' ? 'Pas encore payé.' : 'Ce séjour n\'a pas eu lieu.' }}</p>
          </section>
        </template>
      </DataColumns>

      <BookingCancelModal v-if="cancelling" mode="host" :booking-id="booking.id" :check-in="booking.check_in" :check-out="booking.check_out" :guest-name="guest" @close="cancelling = false" @done="onCancelled" />
    </div>
  </div>
</template>
