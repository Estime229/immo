<script setup lang="ts">
import type { BookingSummary } from '~/types/tenant'
import type { LandlordBookingSummary } from '~/types/landlordBookings'
import { bookingState, nightsOf } from '~/utils/bookings'
import { frDate } from '~/utils/dates'

/** Haut de la page d'un séjour : qui ou quel logement, où ça en est, les dates. Slots : défaut (messages), `actions`. */
const props = defineProps<{ booking: BookingSummary | LandlordBookingSummary; side: 'landlord' | 'tenant'; title: string; subtitle?: string; now: Date }>()
const status = computed(() => bookingState(props.booking, props.side, props.now))
const nights = computed(() => nightsOf(props.booking))
function day(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
}
</script>

<template>
  <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
    <div class="flex items-start gap-3.5">
      <DataDateTile :date="booking.check_in" :muted="status.tone === 'neutral'" class="flex-none" />
      <div class="min-w-0 flex-1">
        <h2 class="m-0 font-display text-[21px] font-bold leading-tight tracking-[-.02em] [overflow-wrap:anywhere] sm:text-[24px]">{{ title }}</h2>
        <p v-if="subtitle" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">{{ subtitle }}</p>
        <p class="mb-0 mt-2.5 flex flex-wrap gap-2">
          <CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge>
          <CoreBadge v-if="booking.extended_from_booking_id" tone="info">Prolongation</CoreBadge>
        </p>
      </div>
    </div>
    <dl class="m-0 mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      <div><dt class="text-[14px] text-[var(--text-muted)]">Arrivée</dt><dd class="m-0 mt-0.5 text-[15px] font-bold">{{ day(booking.check_in) }}</dd></div>
      <div><dt class="text-[14px] text-[var(--text-muted)]">Départ</dt><dd class="m-0 mt-0.5 text-[15px] font-bold">{{ day(booking.check_out) }}</dd></div>
      <div><dt class="text-[14px] text-[var(--text-muted)]">Durée</dt><dd class="m-0 mt-0.5 text-[15px] font-bold">{{ nights }} nuit{{ nights > 1 ? 's' : '' }}</dd></div>
    </dl>
    <slot />
    <div v-if="$slots.actions" class="mt-4.5 border-t border-sand-200 pt-4.5"><slot name="actions" /></div>
  </section>
</template>
