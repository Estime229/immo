<script setup lang="ts">
import { FileText } from '@lucide/vue'
import type { LeaseSummary, RentalRequestSummary, VisitSummary } from '~/types/tenant'
import { frDate } from '~/utils/dates'
import { leasePhase } from '~/utils/leases'
import { candidateName, candidateVisit, candidatureState, draftLeaseFor, groupByUnit } from '~/utils/rentalRequests'

/**
 * Candidatures, la même liste pour le propriétaire (reçues, celles d'un même logement à la suite) et
 * le locataire (envoyées). Le détail et les actions sont sur la page de la candidature.
 */
const props = defineProps<{ side: 'landlord' | 'tenant' }>()
const landlord = props.side === 'landlord'
const base = landlord ? '/pro/candidatures' : '/locataire/candidatures'
const route = useRoute()
const router = useRouter()
const rentalApi = useRentalRequestsApi()
const leasesApi = useLeasesApi()
const visitsApi = useVisitsApi()
const tenantCounts = useProTenantCounts()
const leases = ref<LeaseSummary[]>([])
const visits = ref<VisitSummary[]>([])
const block = useFetchBlock(async () => {
  const [requests, l, v] = await Promise.all([
    rentalApi.fetchMine(props.side),
    leasesApi.fetchMine().catch(() => [] as LeaseSummary[]),
    landlord ? visitsApi.fetchMine('landlord').catch(() => [] as VisitSummary[]) : []
  ])
  leases.value = l
  visits.value = v
  if (landlord) tenantCounts.set('candidatures', requests.filter(r => r.status === 'pending').length)
  return requests
})
onMounted(async () => {
  const old = typeof route.query.request === 'string' ? route.query.request : ''
  if (!landlord) useCandidaturesBadge().markAllSeen()
  if (old && landlord) return navigateTo(`${base}/${old}`, { replace: true })
  await block.load()
  // Un candidat écarté a pu recevoir l'identifiant de la candidature retenue : on n'ouvre que les siennes.
  if (old && block.items.value.some(r => r.id === old)) await navigateTo(`${base}/${old}`, { replace: true })
})

type Tab = 'current' | 'past'
/** Onglet dans l'URL (`?vue=terminees`). */
const tab = computed<Tab>(() => (route.query.vue === 'terminees' ? 'past' : 'current'))
function setTab(v: Tab) {
  router.replace({ query: { ...route.query, vue: v === 'past' ? 'terminees' : undefined } })
}
/** Propriétaire : ce qui attend sa réponse, puis le traité. Locataire : une candidature retenue continue, elle reste devant. */
const isCurrent = (r: RentalRequestSummary) => r.status === 'pending' || (!landlord && r.status === 'accepted')
const current = computed(() => {
  const list = block.items.value.filter(isCurrent)
  if (landlord) return groupByUnit(list).flatMap(g => g.requests)
  return list.sort((a, b) => Number(b.status === 'accepted') - Number(a.status === 'accepted') || b.created_at.localeCompare(a.created_at))
})
const past = computed(() => block.items.value.filter(r => !isCurrent(r)).sort((a, b) => (b.responded_at ?? b.created_at).localeCompare(a.responded_at ?? a.created_at)))
const tabs = computed(() => [
  { value: 'current' as const, label: landlord ? 'À traiter' : 'En cours', count: current.value.length, empty: landlord ? 'Aucune candidature en attente : tout est traité.' : 'Aucune candidature en cours.' },
  { value: 'past' as const, label: landlord ? 'Traitées' : 'Terminées', count: past.value.length, empty: landlord ? 'Aucune candidature traitée.' : 'Aucune candidature terminée.' }
])
function day(iso: string) {
  return frDate(iso, { day: 'numeric', month: 'short' })
}
const rows = computed(() => (tab.value === 'current' ? current.value : past.value).map((r) => {
  const unit = [r.unit?.name ?? 'Logement supprimé', r.unit?.property?.name].filter(Boolean).join(' — ')
  const lease = r.status === 'accepted' ? draftLeaseFor(leases.value, r.unit_id, r.tenant_id) : null
  const answered = r.responded_at ? `${r.status === 'withdrawn' ? 'Le' : 'Répondu le'} ${day(r.responded_at)}` : ''
  return {
    id: r.id,
    name: candidateName(r),
    avatar: r.tenant?.avatar_url,
    title: landlord ? candidateName(r) : unit,
    subtitle: landlord ? unit : r.unit ? `${formatFcfaShort(Number(r.unit.price))} / mois` : undefined,
    state: candidatureState(r.status, props.side, lease ? leasePhase(lease) : null),
    detail: r.status !== 'pending' ? answered : landlord ? candidateVisit(visits.value, r).text : `Envoyée le ${day(r.created_at)}`
  }
}))
</script>

<template>
  <DataItemList :state="block.state.value" what="les candidatures" :tabs="tabs" :tab="tab" :has-rows="!!rows.length" :icon="FileText" @update:tab="setTab" @retry="block.load">
    <template #empty><slot name="empty" /></template>
    <DataListRow v-for="r in rows" :key="r.id" :to="`${base}/${r.id}`" :title="r.title" :subtitle="r.subtitle">
      <template #lead>
        <CoreAvatar v-if="landlord" :name="r.name" :avatar-url="r.avatar" :size="44" />
        <DataIconTile v-else :icon="FileText" :muted="tab === 'past'" />
      </template>
      <DataRowState :text="r.state.text" :tone="r.state.tone" :detail="r.detail" />
    </DataListRow>
  </DataItemList>
</template>
