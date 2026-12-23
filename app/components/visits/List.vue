<script setup lang="ts">
import { CalendarClock } from '@lucide/vue'
import type { VisitSummary } from '~/types/tenant'
import { frDayTime } from '~/utils/dates'
import { sortVisits, visitBucket, visitDate, visitIsCurrent, visitState, type VisitSide } from '~/utils/visits'

/** Visites, la même liste pour le propriétaire et le locataire ; le détail et les actions sont sur la page de la visite. */
const props = defineProps<{ side: VisitSide }>()
const base = props.side === 'landlord' ? '/pro/visites' : '/locataire/visites'
const route = useRoute()
const router = useRouter()
const visitsApi = useVisitsApi()
const tenantCounts = useProTenantCounts()
const block = useFetchBlock(() => visitsApi.fetchMine(props.side))

async function load() {
  await block.load()
  if (props.side === 'landlord' && block.state.value !== 'error') tenantCounts.set('visites', block.items.value.filter(v => visitBucket(v) === 'todo').length)
}
onMounted(() => {
  // Anciens liens (notifications et emails déjà envoyés).
  const old = route.query.visit
  if (typeof old === 'string' && old) navigateTo(`${base}/${old}`, { replace: true })
  else load()
})

type Tab = 'current' | 'past'
/** Onglet dans l'URL (`?vue=terminees`). */
const tab = computed<Tab>(() => (route.query.vue === 'terminees' ? 'past' : 'current'))
function setTab(v: Tab) {
  router.replace({ query: { ...route.query, vue: v === 'past' ? 'terminees' : undefined } })
}
const inTab = (t: Tab) => block.items.value.filter(v => visitIsCurrent(v, props.side) === (t === 'current'))
const tabs = computed(() => [
  { value: 'current' as const, label: props.side === 'landlord' ? 'En cours' : 'À venir', count: inTab('current').length, empty: props.side === 'landlord' ? 'Aucune visite en cours : tout est traité.' : 'Aucune visite à venir.' },
  { value: 'past' as const, label: 'Terminées', count: inTab('past').length, empty: 'Aucune visite terminée.' }
])
const rows = computed(() => sortVisits(inTab(tab.value), props.side).map((v: VisitSummary) => {
  const unit = v.unit?.name ?? 'Logement supprimé'
  const guest = `${v.tenant?.first_name ?? ''} ${v.tenant?.last_name ?? ''}`.trim() || 'Candidat'
  return {
    id: v.id,
    date: visitDate(v),
    title: props.side === 'landlord' ? guest : unit,
    subtitle: [props.side === 'landlord' ? unit : '', v.unit?.property?.name].filter(Boolean).join(' — ') || undefined,
    state: visitState(v, props.side),
    when: frDayTime(visitDate(v), true)
  }
}))
</script>

<template>
  <DataItemList :state="block.state.value" what="vos visites" :tabs="tabs" :tab="tab" :has-rows="!!rows.length" :icon="CalendarClock" @update:tab="setTab" @retry="load">
    <template #empty><slot name="empty" /></template>
    <DataListRow v-for="r in rows" :key="r.id" :to="`${base}/${r.id}`" :title="r.title" :subtitle="r.subtitle">
      <template #lead><DataDateTile :date="r.date" :muted="tab === 'past'" /></template>
      <DataRowState :text="r.state.text" :tone="r.state.tone" :detail="r.when" />
    </DataListRow>
  </DataItemList>
</template>
