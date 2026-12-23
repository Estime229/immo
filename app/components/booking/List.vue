<script setup lang="ts">
import { CalendarDays } from '@lucide/vue'
import type { BookingSummary } from '~/types/tenant'
import type { LandlordBookingSummary } from '~/types/landlordBookings'
import { bookingPhase, bookingState, bookingTabOf, nightsOf, stayRange, type BookingTab } from '~/utils/bookings'

/**
 * Liste des séjours, la même pour le propriétaire et le locataire : une ligne par séjour, le détail
 * et les actions sur sa page. L'onglet est gardé dans l'URL (`?vue=`).
 */
const props = defineProps<{ side: 'landlord' | 'tenant' }>()
type Booking = BookingSummary | LandlordBookingSummary
const base = props.side === 'landlord' ? '/pro/reservations' : '/locataire/reservations'

const tenantApi = useBookingsApi()
const landlordApi = useLandlordBookingsApi()
const block = useFetchBlock<Booking>(() => (props.side === 'landlord' ? landlordApi.fetchMine() : tenantApi.fetchMine()))
const route = useRoute()
const router = useRouter()

/** Le délai de paiement de 15 min s'écoule à l'écran, sans recharger. */
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  // Anciens liens (notifications et emails déjà envoyés) : `?booking=` ouvrait la carte dans la liste.
  const old = route.query.booking
  if (typeof old === 'string' && old) {
    navigateTo({ path: `${base}/${old}`, query: route.query.pay === '1' ? { pay: '1' } : {} }, { replace: true })
    return
  }
  block.load()
  useLandlordReservationsBadge().markAllSeen()
  timer = setInterval(() => { now.value = new Date() }, 15000)
})
onUnmounted(() => { if (timer) clearInterval(timer) })

const TABS: { value: BookingTab; label: string; empty: string }[] = [
  { value: 'upcoming', label: 'À venir', empty: 'Aucun séjour à venir.' },
  { value: 'past', label: 'Passés', empty: 'Aucun séjour passé.' },
  { value: 'cancelled', label: 'Annulés', empty: 'Aucun séjour annulé.' }
]
const tab = computed<BookingTab>(() => TABS.find(t => t.value === route.query.vue)?.value ?? 'upcoming')
function setTab(v: string) {
  router.replace({ query: { ...route.query, vue: v === 'upcoming' ? undefined : v } })
}
const inTab = (t: BookingTab) => block.items.value.filter(b => bookingTabOf(bookingPhase(b, now.value)) === t)
const tabOptions = computed(() => TABS.map(t => ({ value: t.value, label: `${t.label} (${inTab(t.value).length})` })))

const TONE = { ok: 'text-ok-fg', warn: 'text-warn-fg', danger: 'text-danger-fg', neutral: 'text-[var(--text-muted)]' } as const
function guestName(b: Booking) {
  const t = 'tenant' in b ? b.tenant : undefined
  return `${t?.first_name ?? ''} ${t?.last_name ?? ''}`.trim() || 'Locataire'
}
const rows = computed(() => inTab(tab.value)
  .sort((a, b) => {
    // Un séjour à payer sous 15 min passe devant, puis l'arrivée la plus proche ; le passé, du plus récent au plus ancien.
    const hold = Number(bookingPhase(b, now.value) === 'hold') - Number(bookingPhase(a, now.value) === 'hold')
    return tab.value === 'upcoming' ? hold || a.check_in.localeCompare(b.check_in) : b.check_in.localeCompare(a.check_in)
  })
  .map((b) => {
    const nights = nightsOf(b)
    const unit = b.unit?.name ?? 'Logement retiré de la plateforme'
    return {
      id: b.id,
      date: b.check_in,
      title: props.side === 'landlord' ? guestName(b) : unit,
      subtitle: [props.side === 'landlord' ? unit : '', b.extended_from_booking_id ? 'Prolongation' : ''].filter(Boolean).join(' · ') || undefined,
      state: bookingState(b, props.side, now.value),
      dates: `${stayRange(b.check_in, b.check_out, now.value)} · ${nights} nuit${nights > 1 ? 's' : ''}`
    }
  }))
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="block.items.value.length || $slots.action" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
      <FormsSegmentedControl v-if="block.items.value.length" :model-value="tab" :options="tabOptions" size="sm" class="max-sm:[&>button]:px-3" @update:model-value="setTab" />
      <span v-else />
      <slot name="action" />
    </div>

    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos séjours pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>

    <slot v-else-if="block.state.value === 'empty'" name="empty" />

    <FeedbackEmptyState v-else-if="!rows.length" compact :icon="CalendarDays" :description="TABS.find(t => t.value === tab)!.empty" />

    <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
      <DataListRow v-for="r in rows" :key="r.id" :to="`${base}/${r.id}`" :title="r.title" :subtitle="r.subtitle" data-testid="booking-row">
        <template #lead><DataDateTile :date="r.date" :muted="tab !== 'upcoming'" /></template>
        <p class="m-0 text-[15px] font-semibold" :class="TONE[r.state.tone]">{{ r.state.text }}</p>
        <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ r.dates }}</p>
      </DataListRow>
    </ul>
  </div>
</template>
