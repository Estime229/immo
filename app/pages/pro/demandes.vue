<script setup lang="ts">
import { ArrowRight, Check, SearchX } from '@lucide/vue'
import type { HousingRequestOpenItem } from '~/types/tenant'
import type { PropertySearchResult } from '~/types/property'
import {
  answeredFromResponses, daysAgoLabel, hasOpenRequestFilter, OPEN_REQUEST_QUERY, openRequestFilterHint, openRequestFilters, REQUEST_FREQUENCY_LABEL,
  requestBudgetLabel, type AnsweredEntry, type OpenRequestCriteria
} from '~/utils/housingRequest'
import { applyMoneyInput, formatMoneyInput, moneyDigits } from '~/utils/moneyInput'

definePageMeta({ layout: 'pro' })

const housingRequestsApi = useHousingRequestsApi()
const landlordPropertiesApi = useLandlordPropertiesApi()
const refData = useReferenceData()
const tenantCounts = useProTenantCounts()

/*
 * ---- Filtres appliqués par l'API (#35), dans l'URL (`?ville=…&chambres=2`) + pagination ----
 * Ville, quartier, type de logement, séjour ou location : ce que cherche le locataire.
 * Chambres, ameublement, loyer : ce que le propriétaire peut proposer.
 */
const route = useRoute()
const router = useRouter()
const FREQUENCIES = [{ value: '', label: 'Tout' }, { value: 'monthly', label: 'Location' }, { value: 'daily', label: 'Séjour' }]
const BEDROOMS = [1, 2, 3, 4, 5].map(n => ({ value: String(n), label: `${n} chambre${n > 1 ? 's' : ''}` }))
const SELECT_CLASS = 'h-[42px] max-w-full rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold text-sand-900'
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
    rent: queryValue(OPEN_REQUEST_QUERY.rent)
  }
})
const filtered = computed(() => hasOpenRequestFilter(criteria.value))
const filterHint = computed(() => openRequestFilterHint(criteria.value))
function setFilter(key: keyof OpenRequestCriteria, value: string) {
  const query = { ...route.query }
  if (value) query[OPEN_REQUEST_QUERY[key]] = value
  else delete query[OPEN_REQUEST_QUERY[key]]
  // Le quartier appartient à la ville : changer de ville l'efface.
  if (key === 'city') delete query[OPEN_REQUEST_QUERY.neighborhood]
  router.replace({ query })
}
function resetFilters() {
  const keys = Object.values(OPEN_REQUEST_QUERY)
  router.replace({ query: Object.fromEntries(Object.entries(route.query).filter(([k]) => !keys.includes(k))) })
}
/** Loyer saisi (chiffres seuls, groupés à l'affichage) : appliqué à la validation — Entrée ou sortie du champ —, pas à chaque chiffre tapé. */
const rentInput = ref(criteria.value.rent)
watch(() => criteria.value.rent, v => { rentInput.value = v })
function applyRent() {
  const digits = moneyDigits(rentInput.value)
  if (digits !== criteria.value.rent) setFilter('rent', Number(digits) > 0 ? digits : '')
}
const cities = ref<{ id: string; name: string }[]>([])
const neighborhoods = ref<{ id: string; name: string }[]>([])
const unitTypes = ref<{ id: string; label: string }[]>([])
const furnishedOptions = ref<{ code: string; label: string }[]>([])
async function loadNeighborhoods(cityId: string) {
  try {
    neighborhoods.value = cityId ? await refData.fetchNeighborhoods(cityId) : []
  } catch {
    neighborhoods.value = []
  }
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
  } else {
    loadingMore.value = true
  }
  const c = criteria.value
  try {
    const res = await housingRequestsApi.fetchOpen({ ...openRequestFilters(c), page: page.value, limit: PAGE_SIZE })
    if (seq !== loadSeq) return
    items.value = reset ? res.data : [...items.value, ...res.data]
    total.value = res.total
    state.value = 'success'
    // Onglet « Demandes » : même chiffre que le menu (toutes les demandes ouvertes), donc seulement sans filtre.
    if (!hasOpenRequestFilter(c)) tenantCounts.set('demandes', res.total)
  } catch {
    if (seq === loadSeq && reset) state.value = 'error'
  } finally {
    if (seq === loadSeq) loadingMore.value = false
  }
}
function loadMore() {
  page.value++
  load(false)
}
watch(() => JSON.stringify(openRequestFilters(criteria.value)), () => load(true))
onMounted(async () => {
  load(true)
  if (criteria.value.city) loadNeighborhoods(criteria.value.city)
  const [c, ut, f] = await Promise.allSettled([refData.fetchCities(), refData.fetchRef('UNIT_TYPE'), refData.fetchRef('FURNISHED_LEVEL')])
  // Une liste qui ne charge pas retire seulement son filtre : les demandes, elles, s'affichent.
  cities.value = c.status === 'fulfilled' ? c.value : []
  unitTypes.value = ut.status === 'fulfilled' ? ut.value.map(e => ({ id: e.id, label: e.labels.fr ?? e.code })) : []
  furnishedOptions.value = f.status === 'fulfilled' ? f.value.map(e => ({ code: e.code, label: e.labels.fr ?? e.code })) : []
})

/**
 * Unités proposables : on charge les biens du propriétaire. Une unité occupée
 * est refusée côté écran — l'API l'accepte (constaté en live), mais proposer
 * un logement indisponible fait perdre du temps au locataire.
 */
const myUnits = ref<{ id: string; label: string; price: number; occupied: boolean }[]>([])
const unitsLoaded = ref(false)
onMounted(async () => {
  try {
    const res = await landlordPropertiesApi.fetchMine({ limit: 100 })
    myUnits.value = (res.data as PropertySearchResult[]).flatMap(p =>
      (p.units ?? []).map(u => ({ id: u.id, label: `${u.name} — ${p.name}`, price: Number(u.price), occupied: u.unit_status === 'occupied' }))
    )
  } catch {
    myUnits.value = []
  } finally {
    unitsLoaded.value = true
  }
})

/**
 * Demandes auxquelles le propriétaire a déjà répondu, lues dans l'API
 * (`GET /housing-requests/responses/mine`, #34) : elles le suivent d'un
 * appareil à l'autre. Avant cette route, elles n'étaient gardées que dans
 * le navigateur. En cas d'échec, seul le badge « Déjà proposé » manque :
 * l'API refuse de toute façon de proposer deux fois la même unité.
 */
const answered = ref<Record<string, AnsweredEntry>>({})
onMounted(async () => {
  try {
    answered.value = answeredFromResponses(await housingRequestsApi.fetchMyResponses())
  } catch {
    answered.value = {}
  }
})
function onAnswered(payload: { requestId: string; unitId: string; conversationId: string | null }) {
  const prev = answered.value[payload.requestId] ?? { unitIds: [], conversationId: null }
  answered.value = {
    ...answered.value,
    [payload.requestId]: { unitIds: [...new Set([...prev.unitIds, payload.unitId])], conversationId: payload.conversationId ?? prev.conversationId }
  }
}

const selected = ref<HousingRequestOpenItem | null>(null)
function requesterName(r: HousingRequestOpenItem) {
  return r.requester_display_name ?? 'Locataire'
}
function criteriaLine(r: HousingRequestOpenItem) {
  return [r.desired_billing_frequency ? REQUEST_FREQUENCY_LABEL[r.desired_billing_frequency] : '', r.neighborhood?.name, r.city?.name].filter(Boolean).join(' · ')
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <p class="mb-4.5 mt-0 max-w-[720px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
      Demandes de logement publiées par des locataires. Proposez un de vos logements libres : une conversation s'ouvre avec le locataire, qui est notifié.
    </p>

    <div class="mb-3 rounded-card bg-white p-4 shadow-soft sm:p-5">
      <div class="flex flex-wrap items-center gap-2.5">
        <select :value="criteria.city" aria-label="Ville" :class="SELECT_CLASS" @change="setFilter('city', ($event.target as HTMLSelectElement).value)">
          <option value="">Toutes les villes</option>
          <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <select v-if="criteria.city" :value="criteria.neighborhood" aria-label="Quartier" :class="SELECT_CLASS" @change="setFilter('neighborhood', ($event.target as HTMLSelectElement).value)">
          <option value="">Tous les quartiers</option>
          <option v-for="n in neighborhoods" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
        <select v-if="unitTypes.length" :value="criteria.unitType" aria-label="Type de logement" :class="SELECT_CLASS" @change="setFilter('unitType', ($event.target as HTMLSelectElement).value)">
          <option value="">Tous les types</option>
          <option v-for="t in unitTypes" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
        <FormsSegmentedControl :options="FREQUENCIES" :model-value="criteria.frequency" size="sm" @update:model-value="v => setFilter('frequency', v)" />
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-2.5 border-t border-sand-200 pt-3">
        <span class="w-full text-[12px] font-black uppercase tracking-label text-[var(--text-faint)] sm:w-auto sm:pr-1">Vous proposez</span>
        <select :value="criteria.bedrooms" aria-label="Chambres de votre logement" :class="SELECT_CLASS" @change="setFilter('bedrooms', ($event.target as HTMLSelectElement).value)">
          <option value="">Chambres : toutes</option>
          <option v-for="b in BEDROOMS" :key="b.value" :value="b.value">{{ b.label }}</option>
        </select>
        <select v-if="furnishedOptions.length" :value="criteria.furnished" aria-label="Ameublement de votre logement" :class="SELECT_CLASS" @change="setFilter('furnished', ($event.target as HTMLSelectElement).value)">
          <option value="">Ameublement : tous</option>
          <option v-for="o in furnishedOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
        </select>
        <label class="flex h-[42px] items-center gap-2 rounded-pill border border-[var(--border-default)] bg-white pl-3.5 pr-3.5 focus-within:border-green-600">
          <span class="text-[15px] font-semibold text-[var(--text-muted)]">Prix</span>
          <input
            :value="formatMoneyInput(rentInput)"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            placeholder="85 000"
            aria-label="Votre prix (loyer au mois ou prix à la nuit), en FCFA"
            class="h-full w-[92px] border-0 bg-transparent font-mono text-[16px] font-semibold text-sand-900 outline-none placeholder:font-normal placeholder:text-[var(--text-faint)]"
            @input="rentInput = applyMoneyInput($event)"
            @change="applyRent"
            @keydown.enter="applyRent"
          >
          <span class="font-mono text-[14px] font-bold text-[var(--text-faint)]">F</span>
        </label>
      </div>
    </div>
    <div class="mb-4.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span v-if="state === 'success'" class="text-[14px] text-[var(--text-muted)]"><span class="font-mono font-bold text-[var(--text-primary)]">{{ total }}</span> demande{{ total > 1 ? 's' : '' }} ouverte{{ total > 1 ? 's' : '' }}</span>
      <button v-if="filtered" type="button" class="text-[14px] font-bold text-green-700 underline-offset-2 hover:underline" @click="resetFilters">Effacer les filtres</button>
      <p v-if="filterHint" class="m-0 w-full text-[13px] text-[var(--text-faint)]">{{ filterHint }}</p>
    </div>

    <div v-if="state === 'loading'" class="grid grid-cols-1 gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="150" :lines="2" />
    </div>

    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger les demandes pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load(true)">Réessayer</button>
    </FeedbackAlertBanner>

    <div v-else-if="!items.length" class="flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-default)] bg-white px-4 py-10 text-center">
      <span class="grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><SearchX class="h-5 w-5" :stroke-width="1.9" /></span>
      <p class="mb-0 mt-3 max-w-[400px] text-[15px] text-[var(--text-muted)]">
        {{ filtered ? 'Aucune demande ouverte pour ces critères.' : "Aucune demande ouverte pour l'instant. Vous êtes prévenu quand une nouvelle demande correspond à vos biens." }}
      </p>
      <CoreButton v-if="filtered" size="sm" tone="secondary" class="mt-4" @click="resetFilters">Voir toutes les demandes</CoreButton>
    </div>

    <template v-else>
      <div class="grid grid-cols-1 gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
        <button
          v-for="r in items"
          :key="r.id"
          type="button"
          class="group flex flex-col rounded-card bg-white shadow-soft p-5.5 text-left transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-0.5 hover:shadow-raised"
          @click="selected = r"
        >
          <div class="flex w-full items-center gap-3">
            <CoreAvatar :name="requesterName(r)" :size="38" color="var(--color-info-fg)" />
            <div class="min-w-0 flex-1">
              <p class="m-0 truncate text-[15px] font-bold">{{ requesterName(r) }}</p>
              <p class="mb-0 mt-0.5 font-mono text-[14px] text-[var(--text-muted)]">{{ requestBudgetLabel(r) ?? 'Budget non précisé' }}</p>
            </div>
            <span class="flex-none text-[13px] text-[var(--text-faint)]">{{ daysAgoLabel(r.created_at) }}</span>
          </div>
          <p v-if="criteriaLine(r)" class="mb-0 mt-3 text-[14px] font-semibold text-[var(--text-secondary)]">{{ criteriaLine(r) }}</p>
          <p class="mb-0 mt-1.5 line-clamp-3 flex-1 text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">«&nbsp;{{ r.description }}&nbsp;»</p>
          <div class="mt-3.5 flex w-full items-center justify-between gap-2 border-t border-sand-200 pt-3">
            <CoreBadge v-if="answered[r.id]" tone="ok"><Check class="h-3.5 w-3.5" :stroke-width="2.2" />Déjà proposé</CoreBadge>
            <CoreBadge v-else tone="neutral">Demande ouverte</CoreBadge>
            <span class="inline-flex items-center gap-1 text-[14px] font-bold text-green-700">Voir le détail <ArrowRight class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" :stroke-width="2" /></span>
          </div>
        </button>
      </div>
      <div v-if="items.length < total" class="mt-4.5 text-center">
        <CoreButton tone="secondary" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? 'Chargement…' : `Voir plus (${total - items.length} restante${total - items.length > 1 ? 's' : ''})` }}</CoreButton>
      </div>
    </template>

    <ProHousingRequestDetailModal
      v-if="selected"
      :request="selected"
      :my-units="myUnits"
      :units-loaded="unitsLoaded"
      :answered="answered[selected.id] ?? null"
      @close="selected = null"
      @answered="onAnswered"
    />
  </div>
</template>
