<script setup lang="ts">
import { Megaphone, SlidersHorizontal } from '@lucide/vue'
import type { HousingRequestOpenItem } from '~/types/tenant'
import {
  daysAgoLabel, hasOpenRequestFilter, OPEN_REQUEST_QUERY, openRequestFilterHint, openRequestFilters, requestBudgetLabel, requestTitle, type OpenRequestCriteria
} from '~/utils/housingRequest'

definePageMeta({ layout: 'pro' })

const housingRequestsApi = useHousingRequestsApi()
const refData = useReferenceData()
const tenantCounts = useProTenantCounts()

/*
 * ---- Filtres appliqués par l'API (#35), dans l'URL (`?ville=…&chambres=2`) + pagination ----
 * La ville et la formule sont dans la page ; les autres critères s'ouvrent dans une fenêtre.
 */
const route = useRoute()
const router = useRouter()
const FREQUENCIES = [{ value: '', label: 'Tout' }, { value: 'monthly', label: 'Location' }, { value: 'daily', label: 'Séjour' }]
function queryValue(key: string) {
  const v = route.query[key]
  return typeof v === 'string' ? v : ''
}
const criteria = computed<OpenRequestCriteria>(() => {
  const type = queryValue(OPEN_REQUEST_QUERY.frequency)
  return {
    city: queryValue(OPEN_REQUEST_QUERY.city),
    neighborhood: queryValue(OPEN_REQUEST_QUERY.neighborhood),
    unitType: queryValue(OPEN_REQUEST_QUERY.unitType),
    frequency: type === 'monthly' || type === 'daily' ? type : '',
    bedrooms: queryValue(OPEN_REQUEST_QUERY.bedrooms),
    furnished: queryValue(OPEN_REQUEST_QUERY.furnished),
    rent: queryValue(OPEN_REQUEST_QUERY.rent).replace(/\D/g, '')
  }
})
const filtered = computed(() => hasOpenRequestFilter(criteria.value))
const filterHint = computed(() => openRequestFilterHint(criteria.value))
const moreCount = computed(() => [criteria.value.neighborhood, criteria.value.unitType, criteria.value.bedrooms, criteria.value.furnished, criteria.value.rent].filter(Boolean).length)
const showFilters = ref(false)
function setFilters(values: Partial<OpenRequestCriteria>) {
  const query = { ...route.query }
  // Le quartier appartient à la ville : changer de ville l'efface.
  const next = 'city' in values ? { ...values, neighborhood: '' } : values
  for (const [key, value] of Object.entries(next)) {
    const name = OPEN_REQUEST_QUERY[key as keyof OpenRequestCriteria]
    if (value) query[name] = value
    else delete query[name]
  }
  router.replace({ query })
}
function resetFilters() {
  const keys = Object.values(OPEN_REQUEST_QUERY)
  router.replace({ query: Object.fromEntries(Object.entries(route.query).filter(([k]) => !keys.includes(k))) })
}
const cities = ref<{ id: string; name: string }[]>([])
const neighborhoods = ref<{ id: string; name: string }[]>([])
const unitTypes = ref<{ id: string; label: string }[]>([])
const furnishedOptions = ref<{ code: string; label: string }[]>([])
async function loadNeighborhoods(cityId: string) {
  neighborhoods.value = cityId ? await refData.fetchNeighborhoods(cityId).catch(() => []) : []
}
watch(() => criteria.value.city, loadNeighborhoods)

const items = ref<HousingRequestOpenItem[]>([])
const total = ref(0)
const page = ref(1)
const state = ref<'loading' | 'error' | 'success'>('loading')
const loadingMore = ref(false)
const PAGE_SIZE = 24
/** Une réponse lente d'un filtre précédent n'écrase jamais la plus récente. */
let loadSeq = 0
async function load(reset = true) {
  const seq = reset ? ++loadSeq : loadSeq
  if (reset) {
    page.value = 1
    state.value = 'loading'
  } else loadingMore.value = true
  const c = criteria.value
  try {
    const res = await housingRequestsApi.fetchOpen({ ...openRequestFilters(c), page: page.value, limit: PAGE_SIZE })
    if (seq !== loadSeq) return
    items.value = reset ? res.data : [...items.value, ...res.data]
    total.value = res.total
    state.value = 'success'
    // Compteur du menu : toutes les demandes ouvertes, donc seulement sans filtre.
    if (!hasOpenRequestFilter(c)) tenantCounts.set('demandes', res.total)
  } catch {
    if (seq === loadSeq && reset) state.value = 'error'
    if (seq === loadSeq && !reset) page.value--
  } finally {
    if (seq === loadSeq) loadingMore.value = false
  }
}
function loadMore() {
  page.value++
  load(false)
}
watch(() => JSON.stringify(openRequestFilters(criteria.value)), () => load(true))

/** Demandes auxquelles le propriétaire a déjà répondu (#34). En cas d'échec, seule la mention « Déjà proposé » manque. */
const answered = ref<Set<string>>(new Set())
onMounted(async () => {
  load(true)
  housingRequestsApi.fetchMyResponses().then((r) => { answered.value = new Set(r.map(x => x.housing_request_id)) }).catch(() => {})
  if (criteria.value.city) loadNeighborhoods(criteria.value.city)
  const [c, ut, f] = await Promise.allSettled([refData.fetchCities(), refData.fetchRef('UNIT_TYPE'), refData.fetchRef('FURNISHED_LEVEL')])
  // Une liste qui ne charge pas retire seulement son filtre : les demandes, elles, s'affichent.
  cities.value = c.status === 'fulfilled' ? c.value : []
  unitTypes.value = ut.status === 'fulfilled' ? ut.value.map(e => ({ id: e.id, label: e.labels.fr ?? e.code })) : []
  furnishedOptions.value = f.status === 'fulfilled' ? f.value.map(e => ({ code: e.code, label: e.labels.fr ?? e.code })) : []
})
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div class="mb-4 flex flex-wrap items-center gap-2.5">
      <FormsSegmentedControl :options="FREQUENCIES" :model-value="criteria.frequency" size="sm" @update:model-value="v => setFilters({ frequency: v })" />
      <select :value="criteria.city" aria-label="Ville" class="h-11 max-w-full rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold text-sand-900" @change="setFilters({ city: ($event.target as HTMLSelectElement).value })">
        <option value="">Toutes les villes</option>
        <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <button type="button" class="inline-flex h-11 items-center gap-1.5 rounded-pill border bg-white px-4 text-[14px] font-bold text-sand-900" :class="moreCount ? 'border-green-600' : 'border-[var(--border-default)]'" @click="showFilters = true">
        <SlidersHorizontal class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Filtres<template v-if="moreCount"> ({{ moreCount }})</template>
      </button>
    </div>
    <div class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[var(--text-muted)]">
      <span v-if="state === 'success'">{{ total }} demande{{ total > 1 ? 's' : '' }} de logement</span>
      <button v-if="filtered" type="button" class="inline-flex min-h-11 items-center font-bold text-green-700 sm:min-h-0" @click="resetFilters">Effacer les filtres</button>
      <p v-if="filterHint" class="m-0 w-full">{{ filterHint }}</p>
    </div>

    <div v-if="state === 'loading'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger les demandes pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load(true)">Réessayer</button>
    </FeedbackAlertBanner>
    <FeedbackEmptyState v-else-if="!items.length" compact :icon="Megaphone" :description="filtered ? 'Aucune demande pour ces critères.' : 'Aucune demande pour l\'instant. Vous êtes prévenu quand une demande correspond à un de vos logements libres.'" />
    <template v-else>
      <ul class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
        <DataListRow v-for="r in items" :key="r.id" :to="`/pro/demandes/${r.id}`" :title="requestTitle(r, 'Logement recherché', true)" :subtitle="r.description">
          <template #lead><DataIconTile :icon="Megaphone" :muted="answered.has(r.id)" /></template>
          <DataRowState v-if="answered.has(r.id)" text="Déjà proposé" tone="ok" :detail="`${r.requester_display_name ?? 'Locataire'} · ${daysAgoLabel(r.created_at)}`" />
          <div v-else>
            <p class="m-0 text-[15px] font-semibold first-letter:uppercase">{{ requestBudgetLabel(r) ?? 'Budget non précisé' }}</p>
            <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ r.requester_display_name ?? 'Locataire' }} · {{ daysAgoLabel(r.created_at) }}</p>
          </div>
        </DataListRow>
      </ul>
      <div v-if="items.length < total" class="mt-4.5 text-center">
        <CoreButton tone="secondary" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? 'Chargement…' : `Voir plus (${total - items.length} restante${total - items.length > 1 ? 's' : ''})` }}</CoreButton>
      </div>
    </template>
    <ProDemandFiltersModal v-if="showFilters" :value="criteria" :neighborhoods="neighborhoods" :unit-types="unitTypes" :furnished="furnishedOptions" @close="showFilters = false" @apply="v => { showFilters = false; setFilters({ neighborhood: v.neighborhood, unitType: v.unitType, bedrooms: v.bedrooms, furnished: v.furnished, rent: Number(v.rent) > 0 ? v.rent : '' }) }" />
  </div>
</template>
