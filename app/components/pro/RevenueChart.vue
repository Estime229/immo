<script setup lang="ts">
import type { LandlordStats } from '~/types/landlord'
import { frDate } from '~/utils/dates'

/** Loyers encaissés mois par mois (avant : sur l'accueil du propriétaire). Séjours à la nuit non compris : l'API ne les y compte pas. */
const statsApi = useLandlordStatsApi()
const stats = ref<LandlordStats | null>(null)
const state = ref<'loading' | 'success' | 'error'>('loading')
async function load() {
  state.value = 'loading'
  try {
    stats.value = await statsApi.fetchStats()
    state.value = 'success'
  } catch {
    state.value = 'error'
  }
}
onMounted(load)

const bars = computed(() => {
  const months = stats.value?.monthlyRevenue ?? []
  const max = Math.max(1, ...months.map(m => m.revenue))
  return months.map((m, i) => ({
    key: m.month,
    height: `${Math.round((m.revenue / max) * 100)}%`,
    label: frDate(`${m.month}-01T12:00:00`, { month: 'short' }),
    amount: formatFcfa(m.revenue),
    current: i === months.length - 1
  }))
})
</script>

<template>
  <DataSkeletonCard v-if="state === 'loading'" :height="200" :lines="1" />
  <FeedbackAlertBanner v-else-if="state === 'error' || !stats" tone="warn">
    Vos revenus n'ont pas pu se charger.
    <button type="button" class="ml-1 font-bold underline" @click="load">Réessayer</button>
  </FeedbackAlertBanner>
  <section v-else class="rounded-card bg-white p-5 shadow-soft">
    <h2 class="m-0 text-[18px] font-bold">Loyers encaissés</h2>
    <p class="mb-4 mt-1 text-[14px] text-[var(--text-muted)]">Ce mois : <strong class="text-[var(--text-primary)]">{{ formatFcfa(stats.revenueThisMonth) }}</strong></p>
    <div v-if="bars.length" class="flex h-[150px] items-end gap-1.5">
      <div v-for="b in bars" :key="b.key" class="flex h-full flex-1 flex-col items-center justify-end gap-1.5" :title="`${b.label} : ${b.amount}`">
        <div class="flex h-full w-full items-end justify-center">
          <div class="w-[70%] max-w-[56px] rounded-t" :class="b.current ? 'bg-green-600' : 'bg-green-300'" :style="{ height: b.height }" />
        </div>
        <span class="text-[13px] text-[var(--text-muted)]"><span class="sr-only">{{ b.amount }} en </span>{{ b.label }}</span>
      </div>
    </div>
    <p v-else class="m-0 text-[15px] text-[var(--text-muted)]">Aucun loyer encaissé pour l'instant : ils apparaîtront ici mois par mois.</p>
  </section>
</template>
