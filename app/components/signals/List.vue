<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import type { SignalSummary } from '~/types/tenant'
import { isActiveSignal, isUrgentSignal, signalPlace, signalState, sortSignals, sortSignalsForLandlord, type SignalSide, type SignalTone } from '~/utils/signals'
import { signalIcon } from '~/utils/signalIcons'
import { daysAgoLabel } from '~/utils/housingRequest'

/**
 * Liste des signalements, la même pour le propriétaire et le locataire : une ligne par problème,
 * le détail et les actions sur sa page. `?tab=done` garde l'onglet « Terminés », `?bien=` le bien.
 */
const props = defineProps<{ side: SignalSide }>()
const base = props.side === 'landlord' ? '/pro/signalements' : '/locataire/signalements'

const signalsApi = useSignalsApi()
const block = useFetchBlock(() => signalsApi.list({ as: props.side === 'landlord' ? 'landlord' : 'author' }))
const route = useRoute()
const router = useRouter()

onMounted(() => {
  // Anciens liens (notifications et emails déjà envoyés) : `?signal=` ouvrait la carte dans la liste.
  if (typeof route.query.signal === 'string' && route.query.signal) {
    navigateTo(`${base}/${route.query.signal}`, { replace: true })
    return
  }
  block.load()
  useLandlordSignalementsBadge().markAllSeen()
})
defineExpose({ reload: block.load })

const tab = computed(() => (route.query.tab === 'done' ? 'done' : 'active'))
function setQuery(key: 'tab' | 'bien', value: string) {
  router.replace({ query: { ...route.query, [key]: value || undefined } })
}

/** Avec quelques signalements, tout tient à l'écran : le choix du bien n'aide qu'à partir de là. */
const FILTER_FROM = 6
const propertyFilter = computed(() => (typeof route.query.bien === 'string' ? route.query.bien : ''))
const properties = computed(() => {
  const byId = new Map<string, string>()
  for (const s of block.items.value) if (s.property) byId.set(s.property.id, s.property.name)
  return [...byId].map(([id, name]) => ({ id, name }))
})
const showFilter = computed(() => props.side === 'landlord' && (!!propertyFilter.value || (properties.value.length > 1 && block.items.value.length >= FILTER_FROM)))

const scoped = computed(() => block.items.value.filter(s => !propertyFilter.value || s.property_id === propertyFilter.value))
const active = computed(() => scoped.value.filter(isActiveSignal))
const done = computed(() => scoped.value.filter(s => !isActiveSignal(s)))
const shown = computed(() => {
  const list = tab.value === 'active' ? active.value : done.value
  return props.side === 'landlord' ? sortSignalsForLandlord(list) : sortSignals(list)
})
const tabOptions = computed(() => [
  { value: 'active', label: `En cours (${active.value.length})` },
  { value: 'done', label: `Terminés (${done.value.length})` }
])

const TONE: Record<SignalTone, string> = { warn: 'text-warn-fg', info: 'text-info-fg', ok: 'text-ok-fg', neutral: 'text-[var(--text-muted)]' }
function row(s: SignalSummary) {
  const st = signalState(s, props.side)
  const urgent = isUrgentSignal(s)
  return { id: s.id, title: s.title, place: signalPlace(s), icon: signalIcon(s.signal_type), urgent, text: st.text, tone: urgent && s.status === 'open' ? 'text-danger-fg' : TONE[st.tone], since: `Signalé ${daysAgoLabel(s.created_at)}` }
}
const rows = computed(() => shown.value.map(row))
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="block.items.value.length || $slots.action" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
      <FormsSegmentedControl v-if="block.items.value.length" :model-value="tab" :options="tabOptions" size="sm" @update:model-value="setQuery('tab', $event === 'done' ? 'done' : '')" />
      <span v-else />
      <select v-if="showFilter" :value="propertyFilter" aria-label="Bien" class="h-11 max-w-full cursor-pointer rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold text-sand-900" @change="setQuery('bien', ($event.target as HTMLSelectElement).value)">
        <option value="">Tous les biens</option>
        <option v-for="p in properties" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <slot name="action" />
    </div>

    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger les signalements pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>

    <slot v-else-if="block.state.value === 'empty'" name="empty" />

    <FeedbackEmptyState
      v-else-if="!rows.length"
      compact
      :icon="TriangleAlert"
      :description="propertyFilter ? 'Aucun signalement pour ce bien.' : tab === 'active' ? 'Aucun signalement en cours : tout est traité.' : 'Aucun signalement terminé.'"
    />

    <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
      <DataListRow v-for="r in rows" :key="r.id" :to="`${base}/${r.id}`" :title="r.title" :subtitle="r.place" data-testid="signal-row">
        <template #lead>
          <span class="grid h-11 w-11 place-items-center rounded-md" :class="r.urgent ? 'bg-danger-bg text-danger-fg' : 'bg-sand-200 text-[var(--text-secondary)]'"><component :is="r.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" /></span>
        </template>
        <p class="m-0 text-[15px] font-semibold [overflow-wrap:anywhere]" :class="r.tone"><template v-if="r.urgent"><strong class="text-danger-fg">Urgent</strong> · </template>{{ r.text }}</p>
        <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ r.since }}</p>
      </DataListRow>
    </ul>
  </div>
</template>
