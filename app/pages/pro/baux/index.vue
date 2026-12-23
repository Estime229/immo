<script setup lang="ts">
import { FileText, Plus } from '@lucide/vue'
import type { LeaseSummary } from '~/types/tenant'
import { isClosedLease, landlordLeaseLine, sortLeasesForLandlord, type LeaseLine } from '~/utils/leaseList'

definePageMeta({ layout: 'pro' })

const leasesApi = useLeasesApi()
const authUser = useAuthUser()
/** Côté pro, seulement les baux où l'on n'est pas le locataire (un propriétaire peut aussi louer ailleurs). */
const block = useFetchBlock(async () => (await leasesApi.fetchMine()).filter(l => (l.tenant_id ?? l.tenant.id) !== authUser.value?.id))
onMounted(() => {
  block.load()
  useLandlordBauxBadge().markAllSeen()
})

/* ---- Onglets, gardés dans l'URL (?onglet=termines) ---- */
const route = useRoute()
const router = useRouter()
const tab = computed(() => (route.query.onglet === 'termines' ? 'closed' : 'current'))
function setTab(v: string) {
  router.replace({ query: { ...route.query, onglet: v === 'closed' ? 'termines' : undefined } })
}
const current = computed(() => block.items.value.filter(l => !isClosedLease(l)))
const closed = computed(() => block.items.value.filter(isClosedLease))
const tabs = computed(() => [
  { value: 'current', label: `En cours (${current.value.length})` },
  { value: 'closed', label: `Terminés (${closed.value.length})` }
])

const TONE: Record<LeaseLine['tone'], string> = { danger: 'text-danger-fg', warn: 'text-warn-fg', ok: 'text-ok-fg', neutral: 'text-[var(--text-muted)]' }
function tenantName(l: LeaseSummary) {
  return `${l.tenant.first_name ?? ''} ${l.tenant.last_name ?? ''}`.trim() || 'Locataire'
}
const rows = computed(() => sortLeasesForLandlord(tab.value === 'current' ? current.value : closed.value).map(l => ({
  id: l.id,
  name: tenantName(l),
  place: [l.unit?.name ?? 'Logement supprimé', l.property?.name].filter(Boolean).join(' — '),
  line: landlordLeaseLine(l)
})))
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos baux pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="block.state.value === 'empty'" :icon="FileText" title="Aucun bail pour l'instant" text="Après une visite ou une candidature retenue, créez le bail : le locataire le signe en ligne, paie la caution et l'avance, et les loyers sont suivis ici.">
      <CoreButton class="inline-flex items-center gap-1.5" @click="navigateTo('/pro/baux/nouveau')"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un bail</CoreButton>
    </ProEmptyPanel>

    <template v-else>
      <div class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
        <FormsSegmentedControl :model-value="tab" :options="tabs" size="sm" @update:model-value="setTab" />
        <CoreButton size="sm" class="inline-flex items-center gap-1.5" @click="navigateTo('/pro/baux/nouveau')"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un bail</CoreButton>
      </div>

      <FeedbackEmptyState v-if="!rows.length" compact :icon="FileText" :description="tab === 'current' ? 'Aucun bail en cours.' : 'Aucun bail terminé.'" />

      <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
        <DataListRow v-for="r in rows" :key="r.id" :to="`/pro/baux/${r.id}`" :title="r.name" :subtitle="r.place" data-testid="lease-row">
          <template #lead><CoreAvatar :name="r.name" :size="44" /></template>
          <p class="m-0 text-[15px] font-semibold" :class="TONE[r.line.tone]">{{ r.line.text }}</p>
          <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ r.line.detail }}</p>
        </DataListRow>
      </ul>
    </template>
  </div>
</template>
