<script setup lang="ts">
import { ChevronDown, Droplets, House, LoaderCircle, Megaphone, RefreshCw, Search, SearchX, SlidersHorizontal, X, Zap } from '@lucide/vue'
import type { PropertySearchFilters, PropertySearchResult } from '~/types/property'
import { flattenSearchResults, type ListingCard } from '~/utils/propertyListing'
import { approximateArea, resolveLocation, type MapMarker } from '~/utils/geo'
import { displayName } from '~/utils/displayName'
import { classifyRental, displayPrice, mapLimited, modeFromCard, priceInMode, RENTAL_SUFFIX, type RentalKey, type RentalMode } from '~/utils/rentalMode'
import { filtersFromQuery, filtersToQuery, rememberSearch, sameSearch, SEARCH_QUERY_KEYS, searchPath, type SearchFiltersState, type SearchSort, type SearchView } from '~/utils/searchPill'

const route = useRoute()
const router = useRouter()
const searchApi = usePropertySearchApi()
const refData = useReferenceData()
const favorites = usePropertyFavorites()
/** Sans compte : fenêtre de connexion, puis ajout aux favoris. */
const toggleFavorite = useFavoriteToggle()
/** Dernière recherche d'un connecté : l'accueil propose de la reprendre (audit Airbnb F7). */
const recent = useRecentActivity()
onMounted(favorites.ensureLoaded)

/**
 * Tous les critères vivent dans l'URL (`utils/searchPill.ts`) : rechargement,
 * lien partagé et retour depuis une fiche gardent la recherche. Avant, seul
 * `mode` y était ; un `?budget=100 000 F` venu de l'accueil donnait « ≤ NaN ».
 */
/** Dernier choix nuit / mois du visiteur (posé par l'accueil) : la page n'a pas de mode « Tous ». */
const rentalChoice = useCookie<string | null>('immo_rental_mode', { default: () => null, maxAge: 60 * 60 * 24 * 365 })
/** Lien sans mode, ou ancien lien « tous » : le dernier choix, sinon à la nuit. */
function readFilters(q: Parameters<typeof filtersFromQuery>[0]): SearchFiltersState {
  const f = filtersFromQuery(q)
  return f.mode === 'tous' ? { ...f, mode: rentalChoice.value === 'mois' ? 'mois' : 'nuit' } : f
}
const initial = readFilters(route.query)

const query = ref(initial.q)
const cityName = ref(initial.city)
const neighborhoodId = ref(initial.neighborhood)
const minBedrooms = ref(initial.bedrooms)
const waterSource = ref(initial.water)
const meterType = ref(initial.meter)
const budget = ref(initial.budget)
const sort = ref<SearchSort>(initial.sort)
/** Point d'entrée depuis les catégories de l'accueil — pas de contrôle dans le tiroir, mais une pastille retirable. */
const unitTypeId = ref(initial.unitType)

const filtersOpen = ref(false)
const view = ref<SearchView>(initial.view)

/* ---- Référentiels réels (villes, quartiers, eau, compteur) ---- */
const cities = ref<{ id: string; name: string }[]>([])
const neighborhoods = ref<{ id: string; name: string }[]>([])
const waterOptions = ref<{ code: string; label: string }[]>([])
const meterOptions = ref<{ code: string; label: string }[]>([])
const unitTypeOptions = ref<{ id: string; code: string; label: string }[]>([])

async function loadNeighborhoods(name: string) {
  const city = cities.value.find(c => c.name === name)
  try {
    neighborhoods.value = city ? await refData.fetchNeighborhoods(city.id) : []
  } catch {
    neighborhoods.value = []
  }
}

onMounted(async () => {
  try {
    const [c, water, meter, unitTypes] = await Promise.all([refData.fetchCities(), refData.fetchRef('WATER_SOURCE'), refData.fetchRef('METER_TYPE'), refData.fetchRef('UNIT_TYPE')])
    cities.value = c
    waterOptions.value = water.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
    meterOptions.value = meter.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
    unitTypeOptions.value = unitTypes.map(e => ({ id: e.id, code: e.code, label: e.labels.fr ?? e.code }))
  } catch {
    // Sans référentiels, le tiroir propose moins de choix : la recherche, elle, fonctionne.
  }
  // Quartier venu de l'URL : la liste de la ville est chargée sans effacer le choix.
  if (cityName.value) loadNeighborhoods(cityName.value)
})

/** Changer de ville efface le quartier — sauf quand la ville et le quartier arrivent ensemble par l'URL. */
let keepNeighborhood = false
watch(cityName, name => {
  if (!keepNeighborhood) neighborhoodId.value = ''
  keepNeighborhood = false
  loadNeighborhoods(name)
})

const waterChips = computed(() => [{ code: '', label: 'Toutes' }, ...waterOptions.value]
  .map(o => ({ label: o.label, active: waterSource.value === o.code, pick: () => { waterSource.value = o.code } })))
const meterChips = computed(() => [{ code: '', label: 'Tous' }, ...meterOptions.value]
  .map(o => ({ label: o.label, active: meterType.value === o.code, pick: () => { meterType.value = o.code } })))

const activeChips = computed(() => {
  const items: { key: string; label: string; remove: () => void }[] = []
  if (query.value.trim()) items.push({ key: 'q', label: `« ${query.value.trim()} »`, remove: () => { query.value = '' } })
  const w = waterOptions.value.find(o => o.code === waterSource.value)
  if (w) items.push({ key: 'water', label: w.label, remove: () => { waterSource.value = '' } })
  const m = meterOptions.value.find(o => o.code === meterType.value)
  if (m) items.push({ key: 'meter', label: `Compteur ${m.label.toLowerCase()}`, remove: () => { meterType.value = '' } })
  if (unitTypeId.value) {
    const ut = unitTypeOptions.value.find(o => o.id === unitTypeId.value)
    items.push({ key: 'unitType', label: ut?.label ?? 'Type de logement', remove: () => { unitTypeId.value = '' } })
  }
  return items
})
/** Ce que règle le tiroir « Plus » (eau, compteur). */
const filterCount = computed(() => [waterSource.value, meterType.value].filter(Boolean).length)

function resetFilters() {
  cityName.value = ''
  neighborhoodId.value = ''
  minBedrooms.value = ''
  waterSource.value = ''
  meterType.value = ''
  budget.value = ''
  unitTypeId.value = ''
}

/* ---- Type de location : à la nuit / au mois ---- */
/**
 * Filtré par l'API (`rental_mode`, BACKEND-ISSUES #13) : seules restent les unités
 * qui ont un prix dans ce mode, et le budget comme le tri par prix portent sur ce
 * prix. La pagination reste donc serveur dans les trois modes. Avant, les modes
 * « À la nuit » / « Au mois » chargeaient jusqu'à 300 biens pour les filtrer ici.
 * Chaque unité porte `nightly_price` / `monthly_price` ; la grille tarifaire n'est
 * lue unité par unité que si l'API ne les renvoie pas.
 */
type RentalFilter = 'tous' | RentalKey
const rentalMode = ref<RentalFilter>(initial.mode)
const modeByUnit = ref<Record<string, RentalMode>>({})
const RENTAL_PARAM: Record<RentalKey, 'nightly' | 'monthly'> = { nuit: 'nightly', mois: 'monthly' }

async function classify(cards: ListingCard[]) {
  const todo = cards.filter(c => !modeByUnit.value[c.unitId])
  if (!todo.length) return
  const modes = await mapLimited(todo, 10, async c => {
    const fromApi = modeFromCard(c)
    if (fromApi) return fromApi
    try {
      return classifyRental(await searchApi.fetchPricing(c.unitId), c.price)
    } catch {
      return null
    }
  })
  const next = { ...modeByUnit.value }
  todo.forEach((c, i) => { if (modes[i]) next[c.unitId] = modes[i]! })
  modeByUnit.value = next
}

/** Ville choisie : la recherche part tout de suite, sans le quartier de l'ancienne ville. */
function pickCity() {
  neighborhoodId.value = ''
  search()
}
function pickRental(key: RentalKey) {
  if (rentalMode.value === key) return
  rentalMode.value = key
  rentalChoice.value = key
  // Un plafond à la nuit n'a pas de sens au mois.
  budget.value = ''
  search()
}

/** Le tri relance la recherche ; passé par ce modèle pour ne pas relancer quand l'URL le change (elle relance déjà). */
const sortModel = computed<SearchSort>({
  get: () => sort.value,
  set: v => { sort.value = v; search() }
})

const RENTAL_OPTIONS: { key: RentalKey; label: string }[] = [{ key: 'nuit', label: 'Quelques nuits' }, { key: 'mois', label: 'Pour y habiter' }]
const VIEW_TABS = [{ value: 'liste', label: 'Liste' }, { value: 'carte', label: 'Carte' }]

/* ---- Résultats réels ---- */
const rawResults = ref<(PropertySearchResult)[]>([])
const allCards = computed<ListingCard[]>(() => flattenSearchResults(rawResults.value))
const total = ref(0)
const page = ref(1)
const status = ref<'idle' | 'loading' | 'empty' | 'emptyFiltered' | 'error' | 'nominal'>('idle')
const loadingMore = ref(false)
const loadMoreError = ref(false)

/** Critères de la dernière recherche lancée — ceux de l'URL et des résultats affichés. */
const applied = ref<SearchFiltersState>({ ...initial })

function currentState(): SearchFiltersState {
  return {
    q: query.value,
    city: cityName.value,
    neighborhood: neighborhoodId.value,
    bedrooms: minBedrooms.value,
    water: waterSource.value,
    meter: meterType.value,
    budget: budget.value,
    sort: sort.value,
    unitType: unitTypeId.value,
    mode: rentalMode.value,
    view: view.value
  }
}

function applyState(f: SearchFiltersState) {
  if (f.city !== cityName.value) keepNeighborhood = true
  query.value = f.q
  cityName.value = f.city
  neighborhoodId.value = f.neighborhood
  minBedrooms.value = f.bedrooms
  waterSource.value = f.water
  meterType.value = f.meter
  budget.value = f.budget
  sort.value = f.sort
  unitTypeId.value = f.unitType
  rentalMode.value = f.mode
  view.value = f.view
}

/** Écrit la recherche lancée dans l'URL (sans entrée d'historique) et la mémorise pour « ← Résultats » de la fiche. */
function syncUrl() {
  const next = filtersToQuery({ ...applied.value, view: view.value })
  rememberSearch(searchPath(next))
  recent.recordSearch(next)
  const others = Object.fromEntries(Object.entries(route.query).filter(([k]) => !(SEARCH_QUERY_KEYS as readonly string[]).includes(k)))
  const target = { ...others, ...next }
  const keys = new Set([...Object.keys(target), ...Object.keys(route.query)])
  const same = [...keys].every(k => String(target[k as keyof typeof target] ?? '') === String(route.query[k] ?? ''))
  if (!same) router.replace({ query: target })
}

const displayItems = computed<{ listing: ListingCard; suffix: string | undefined }[]>(() => {
  const mode = applied.value.mode
  return allCards.value.flatMap(c => {
    const m = modeByUnit.value[c.unitId] ?? modeFromCard(c) ?? undefined
    if (mode === 'tous') {
      const d = displayPrice(m, c.price)
      return [{ listing: { ...c, price: d.price }, suffix: d.suffix }]
    }
    const price = priceInMode(m, mode)
    return price === null ? [] : [{ listing: { ...c, price }, suffix: RENTAL_SUFFIX[mode] }]
  })
})
const listings = computed<ListingCard[]>(() => displayItems.value.map(i => i.listing))
/**
 * `total` compte des biens (pagination serveur) alors que la liste affiche des
 * logements (un bien peut en avoir plusieurs) : comparer les deux masquait
 * « Afficher plus » trop tôt et rendait les derniers biens inaccessibles. On
 * compare donc biens chargés / biens au total.
 */
const hasMore = computed(() => rawResults.value.length < total.value)
/** Logements : exact quand tout est chargé ; sinon le total serveur (en biens), seule donnée disponible. */
const shownTotal = computed(() => (hasMore.value ? total.value : listings.value.length))

function filtersFor(s: SearchFiltersState, pageNumber: number): PropertySearchFilters {
  const f: PropertySearchFilters = { sort: s.sort, page: pageNumber, limit: 12 }
  if (s.mode !== 'tous') f.rental_mode = RENTAL_PARAM[s.mode]
  if (s.q.trim()) f.q = s.q.trim()
  if (s.city) f.city = s.city
  if (s.neighborhood) f.neighborhood_id = s.neighborhood
  // Avec `rental_mode`, l'API compare le budget au prix de ce mode (nuit ou mois), plus au prix de base.
  if (s.budget) f.max_price = Number(s.budget)
  if (s.bedrooms) f.min_bedrooms = Number(s.bedrooms)
  if (s.water) f.water_source = s.water
  if (s.meter) f.meter_type = s.meter
  if (s.unitType) f.unit_type_id = s.unitType
  return f
}

const hasFilters = computed(() => {
  const s = applied.value
  return !!(s.q.trim() || s.city || s.neighborhood || s.budget || s.bedrooms || s.water || s.meter || s.unitType || s.mode !== 'tous')
})
function settleStatus() {
  status.value = listings.value.length === 0 ? (hasFilters.value ? 'emptyFiltered' : 'empty') : 'nominal'
}

/** Une réponse lente d'une recherche précédente n'écrase jamais la plus récente. */
let searchSeq = 0

async function runSearch(append = false) {
  const seq = append ? searchSeq : ++searchSeq
  if (append) {
    loadingMore.value = true
  } else {
    applied.value = currentState()
    syncUrl()
    status.value = 'loading'
  }
  const s = applied.value
  try {
    const res = await searchApi.search(filtersFor(s, page.value))
    if (seq !== searchSeq) return
    const data = res.data as PropertySearchResult[]
    // Ancienne API sans prix par mode : en « nuit » / « mois », on attend le classement pour ne rien afficher au mauvais prix.
    const classified = classify(flattenSearchResults(data))
    if (s.mode !== 'tous') await classified
    if (seq !== searchSeq) return
    rawResults.value = append ? [...rawResults.value, ...data] : data
    total.value = res.total
    settleStatus()
  } catch {
    if (seq !== searchSeq) return
    if (append) loadMoreError.value = true
    else status.value = 'error'
  } finally {
    if (append) loadingMore.value = false
  }
}
function search() {
  page.value = 1
  loadMoreError.value = false
  runSearch()
}
function loadMore() {
  loadMoreError.value = false
  page.value += 1
  runSearch(true)
}
onMounted(() => runSearch())

/** La vue liste/carte n'est pas un critère : elle va dans l'URL sans relancer la recherche. */
watch(view, () => syncUrl())

/**
 * L'URL change sans quitter la page (pilule de recherche de l'en-tête mobile,
 * lien d'une autre page vers /recherche) : le composant n'est pas recréé, on
 * reprend donc les critères de l'URL s'ils diffèrent de la recherche affichée.
 * Nos propres `replace` écrivent la recherche affichée : ils ne relancent rien.
 */
watch(() => route.query, q => {
  if (route.path !== '/recherche') return // on quitte la page : rien à relancer
  const incoming = readFilters(q)
  if (incoming.view !== view.value) view.value = incoming.view
  if (sameSearch(incoming, applied.value)) return
  applyState(incoming)
  search()
})

/** Critères changés (tiroir refermé sans valider) : les résultats affichés ne leur correspondent plus. */
const pendingChanges = computed(() => status.value !== 'loading' && !sameSearch({ ...currentState(), q: applied.value.q }, applied.value))
/** Nouvelle recherche en cours alors que les anciens résultats restent affichés. */
const refreshing = computed(() => status.value === 'loading' && listings.value.length > 0)

function plural(n: number, one: string, many: string) {
  return `${n} ${n > 1 ? many : one}`
}
const resultCount = computed(() => {
  if (status.value === 'loading' && !listings.value.length) return 'Recherche en cours…'
  if (status.value === 'error' || status.value === 'idle') return ''
  return plural(shownTotal.value, 'logement disponible', 'logements disponibles')
})

/** Piste concrète pour sortir d'un résultat vide, d'après les critères appliqués. */
const emptyHint = computed(() => {
  const s = applied.value
  const tips: string[] = []
  if (s.budget) tips.push('un budget plus large')
  if (s.city || s.neighborhood) tips.push(s.neighborhood ? 'tout le quartier ou la ville' : 'une autre ville')
  if (s.bedrooms && s.bedrooms !== '0') tips.push('moins de chambres')
  if (s.mode !== 'tous') tips.push(s.mode === 'nuit' ? 'les locations au mois' : 'les séjours à la nuit')
  if (s.water || s.meter || s.unitType) tips.push('moins de critères')
  if (s.q.trim() && !tips.length) tips.push('une autre recherche')
  return tips.length ? `Essayez ${tips.slice(0, 3).join(', ')}.` : 'Retirez un critère pour voir plus de logements.'
})
function clearAll() {
  resetFilters()
  query.value = ''
  search()
}

/** Critères dont dépend la répartition des prix : tout sauf le budget, le tri et la page. */
const histogramFilters = computed(() => {
  const { sort: _sort, page: _page, limit: _limit, max_price: _max, ...base } = filtersFor(applied.value, 1)
  return base
})
const histogramMode = computed(() => (applied.value.mode === 'mois' ? 'mois' : 'nuit'))

const hoveredId = ref<string | null>(null)
/** Recherche « à la nuit » ou « au mois » : la fiche d'un logement proposé dans les deux modes s'ouvre sur celui-là. */
function openListing(l: ListingCard) {
  if (l.virtual || !l.propertyId) return
  const mode = applied.value.mode
  navigateTo({ path: `/biens/${l.propertyId}`, query: mode === 'tous' ? { unit: l.unitId } : { unit: l.unitId, mode } })
}
async function onFavorite(l: ListingCard) {
  if (!l.propertyId) return
  await toggleFavorite(l.propertyId)
}

/* ---- Vue carte : vraie carte (Leaflet / OpenStreetMap) ----
 * Biens avec un GPS valable → pastille prix dans leur secteur (`approximateArea`, ≈ 400 m) :
 * l'adresse reste masquée jusqu'à la visite, comme sur la fiche — la carte de recherche ne doit
 * pas révéler le point exact que la fiche cache.
 * Les autres (la majorité aujourd'hui) → regroupés par ville en une zone
 * approximative ; un clic sur la zone filtre la recherche sur cette ville. */
const mapMarkers = computed(() => {
  const precise: MapMarker[] = []
  const zones = new Map<string, { lat: number; lng: number; count: number }>()
  for (const p of rawResults.value) {
    const propertyListings = listings.value.filter(l => l.propertyId === p.id)
    if (!propertyListings.length) continue
    const loc = resolveLocation(p)
    if (!loc) continue
    if (loc.precise) {
      const first = propertyListings[0]!
      const area = approximateArea(loc)
      precise.push({ id: first.unitId, lat: area.lat, lng: area.lng, precise: true, label: `${Math.round(first.price / 1000)}k` })
    } else {
      const city = p.city!.name
      const zone = zones.get(city) ?? { lat: loc.lat, lng: loc.lng, count: 0 }
      zone.count += propertyListings.length
      zones.set(city, zone)
    }
  }
  const approx: MapMarker[] = [...zones].map(([city, z]) => ({ id: `zone:${city}`, lat: z.lat, lng: z.lng, precise: false, label: `${displayName(city)} · ${z.count} logement${z.count > 1 ? 's' : ''}`, shortLabel: String(z.count), weight: z.count }))
  return [...approx, ...precise]
})
const approxCount = computed(() => mapMarkers.value.filter(m => !m.precise).length)
function onMapSelect(id: string) {
  if (id.startsWith('zone:')) {
    const city = id.slice(5)
    if (cityName.value !== city) {
      cityName.value = city
      neighborhoodId.value = ''
      search()
    }
    return
  }
  const l = listings.value.find(x => x.unitId === id)
  if (l) openListing(l)
}
</script>

<template>
  <div class="mx-auto max-w-[1240px] animate-[im-fade_.3s_ease_backwards] px-4 pb-[60px] pt-7 sm:px-[26px] md:pt-12">
    <!-- Titre, filtres qui s'appliquent aussitôt, puis le budget avec la répartition des prix. -->
    <div v-reveal="{ y: 16 }" class="relative">
      <div class="relative">
        <h1 class="m-0 font-display text-[30px] font-extrabold leading-[1.1] tracking-[-.04em] sm:text-[44px]">
          {{ rentalMode === 'mois' ? 'Pour y habiter' : 'Quelques nuits' }}
          <span class="text-clay-500">{{ cityName ? `à ${displayName(cityName)}` : 'au Bénin' }}</span>
        </h1>

        <div class="mt-5 flex flex-wrap items-center gap-2">
          <div class="flex gap-1 rounded-pill bg-sand-200 p-1" role="radiogroup" aria-label="Combien de temps restez-vous ?">
            <button
              v-for="t in RENTAL_OPTIONS"
              :key="t.key"
              type="button"
              role="radio"
              :aria-checked="rentalMode === t.key"
              class="whitespace-nowrap rounded-pill px-4 py-2 text-[14px] font-bold transition-colors"
              :class="rentalMode === t.key ? 'bg-green-900 text-white' : 'text-[var(--text-secondary)] hover:text-green-700'"
              @click="pickRental(t.key)"
            >{{ t.label }}</button>
          </div>
          <label class="relative inline-flex items-center">
            <span class="sr-only">Ville</span>
            <select v-model="cityName" @change="pickCity" class="h-11 cursor-pointer appearance-none rounded-pill border bg-white pl-4 pr-9 text-[14px] font-bold text-[var(--text-primary)] outline-none hover:border-green-600 focus-visible:border-green-600 max-w-[220px] truncate border-[var(--border-default)]">
              <option value="">Toutes les villes</option>
              <option v-if="cityName && !cities.some(c => c.name === cityName)" :value="cityName">{{ displayName(cityName) }}</option>
              <option v-for="c in cities" :key="c.id" :value="c.name">{{ displayName(c.name) }}</option>
            </select>
            <ChevronDown class="pointer-events-none absolute right-3 h-4 w-4 text-[var(--text-faint)]" :stroke-width="2" aria-hidden="true" />
          </label>
          <label v-if="neighborhoods.length" class="relative inline-flex items-center">
            <span class="sr-only">Quartier</span>
            <select v-model="neighborhoodId" @change="search" class="h-11 cursor-pointer appearance-none rounded-pill border bg-white pl-4 pr-9 text-[14px] font-bold text-[var(--text-primary)] outline-none hover:border-green-600 focus-visible:border-green-600 max-w-[220px] truncate border-[var(--border-default)]">
              <option value="">Tous les quartiers</option>
              <option v-for="n in neighborhoods" :key="n.id" :value="n.id">{{ displayName(n.name) }}</option>
            </select>
            <ChevronDown class="pointer-events-none absolute right-3 h-4 w-4 text-[var(--text-faint)]" :stroke-width="2" aria-hidden="true" />
          </label>
          <label class="relative inline-flex items-center">
            <span class="sr-only">Chambres minimum</span>
            <select v-model="minBedrooms" @change="search" class="h-11 cursor-pointer appearance-none rounded-pill border bg-white pl-4 pr-9 text-[14px] font-bold text-[var(--text-primary)] outline-none hover:border-green-600 focus-visible:border-green-600 max-w-[220px] truncate border-[var(--border-default)]">
              <option value="">Chambres</option>
              <option value="1">1 chambre et +</option>
              <option value="2">2 chambres et +</option>
              <option value="3">3 chambres et +</option>
            </select>
            <ChevronDown class="pointer-events-none absolute right-3 h-4 w-4 text-[var(--text-faint)]" :stroke-width="2" aria-hidden="true" />
          </label>
          <button type="button" class="flex h-11 items-center gap-2 rounded-pill border px-4 text-[14px] font-bold transition-colors hover:border-green-600" :class="filterCount ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white'" @click="filtersOpen = true">
            <SlidersHorizontal class="h-4 w-4" :stroke-width="2" />Plus
            <span v-if="filterCount" class="grid h-5 min-w-[20px] place-items-center rounded-pill bg-green-700 px-1.5 text-[13px] text-white">{{ filterCount }}</span>
          </button>
        </div>

        <ClientOnly>
          <SearchBudgetHistogram v-model="budget" class="mt-4" :mode="histogramMode" :filters="histogramFilters" @commit="search" />
        </ClientOnly>

          <div v-if="activeChips.length" class="mt-3.5 flex flex-wrap items-center gap-2">
            <span v-for="chip in activeChips" :key="chip.key" class="inline-flex items-center gap-1 rounded-pill bg-white/80 py-1 pl-3.5 pr-1 text-[14px] font-semibold text-green-800 ring-1 ring-green-100">
              {{ chip.label }}
              <button type="button" class="grid h-6 w-6 place-items-center rounded-pill text-green-600 hover:bg-green-50" :aria-label="`Retirer ${chip.label}`" @click="chip.remove(); search()">
                <X class="h-3.5 w-3.5" :stroke-width="2.2" />
              </button>
            </span>
            <button type="button" class="px-1 text-[14px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]" @click="resetFilters(); search()">Tout effacer</button>
          </div>

      <template v-if="filtersOpen">
        <div class="fixed inset-0 z-[80] animate-[im-veil_.25s_ease_both] bg-[rgba(18,60,41,.28)] backdrop-blur-[6px]" @click="filtersOpen = false" />
        <!-- Feuille du bas sur mobile, panneau flottant à gauche dès sm. -->
        <aside class="fixed inset-x-0 bottom-0 z-[81] flex max-h-[90dvh] animate-[im-sheet-up_.36s_var(--ease-standard)_both] flex-col overflow-hidden rounded-t-[28px] bg-[var(--surface-page)] shadow-[0_-12px_48px_rgba(18,60,41,.18)] sm:inset-y-3 sm:bottom-3 sm:left-3 sm:right-auto sm:max-h-none sm:w-[420px] sm:animate-[im-slide-left_.32s_var(--ease-standard)_both] sm:rounded-[28px] sm:shadow-[0_24px_64px_rgba(18,60,41,.22)]" role="dialog" aria-modal="true" aria-label="Affiner la recherche">
          <span aria-hidden="true" class="mx-auto mt-2.5 h-1 w-10 flex-none rounded-pill bg-sand-300 sm:hidden" />
          <div class="flex items-start justify-between gap-4 px-6 pb-2 pt-4 sm:px-7 sm:pt-7">
            <div>
              <h2 class="m-0 flex items-center gap-2 font-display text-[21px] font-bold tracking-[-.025em]">
                Plus de filtres
                <span v-if="filterCount" class="rounded-pill bg-green-50 px-2.5 py-0.5 font-body text-[13px] font-bold tracking-normal text-green-800">{{ filterCount }} actif{{ filterCount > 1 ? 's' : '' }}</span>
              </h2>
              <p class="mb-0 mt-1 text-[14px] text-[var(--text-muted)]">Les résultats se mettent à jour quand vous validez.</p>
            </div>
            <button type="button" class="grid h-11 w-11 flex-none place-items-center rounded-pill bg-white text-sand-800 ring-1 ring-sand-200 transition-colors hover:bg-sand-100" aria-label="Fermer" @click="filtersOpen = false">
              <X class="h-4 w-4" :stroke-width="2" />
            </button>
          </div>

          <div class="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 pt-3 sm:px-5">
            <!-- Équipements -->
            <section class="rounded-[22px] bg-white p-4 ring-1 ring-black/[.03] sm:p-5">
              <p class="mb-3 mt-0 flex items-center gap-2 text-[15px] font-bold"><Droplets class="h-4 w-4 text-green-700" :stroke-width="2" />Source d'eau</p>
              <div class="flex flex-wrap gap-2">
                <button v-for="c in waterChips" :key="c.label" type="button" :aria-pressed="c.active" class="rounded-pill px-3.5 py-2 text-[14px] font-semibold transition-all" :class="c.active ? 'bg-green-50 text-green-800 ring-1 ring-green-300' : 'bg-white text-[var(--text-secondary)] ring-1 ring-sand-200 hover:ring-sand-300'" @click="c.pick">{{ c.label }}</button>
              </div>
              <div class="my-4 h-px bg-sand-200" />
              <p class="mb-3 mt-0 flex items-center gap-2 text-[15px] font-bold"><Zap class="h-4 w-4 text-green-700" :stroke-width="2" />Compteur électrique</p>
              <div class="flex flex-wrap gap-2">
                <button v-for="c in meterChips" :key="c.label" type="button" :aria-pressed="c.active" class="rounded-pill px-3.5 py-2 text-[14px] font-semibold transition-all" :class="c.active ? 'bg-green-50 text-green-800 ring-1 ring-green-300' : 'bg-white text-[var(--text-secondary)] ring-1 ring-sand-200 hover:ring-sand-300'" @click="c.pick">{{ c.label }}</button>
              </div>
            </section>
          </div>

          <div class="flex items-center gap-3 border-t border-sand-200/70 bg-[var(--surface-page)] px-5 py-4 pb-[calc(16px+env(safe-area-inset-bottom))] sm:px-6">
            <button type="button" class="rounded-pill px-4 py-3 text-[15px] font-semibold text-[var(--text-muted)] transition-colors hover:bg-sand-100 hover:text-[var(--text-primary)] disabled:opacity-40" :disabled="!filterCount" @click="resetFilters">Tout effacer</button>
            <button type="button" class="flex h-12 flex-1 items-center justify-center gap-2 rounded-pill bg-green-700 px-6 text-[16px] font-bold text-white shadow-[0_8px_20px_rgba(26,93,62,.25)] transition-colors hover:bg-green-800" @click="filtersOpen = false; search()">
              <Search class="h-4 w-4" :stroke-width="2.2" />Voir les résultats
            </button>
          </div>
        </aside>
      </template>

      </div>
    </div>

    <div class="my-4.5 flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 flex items-center gap-2 text-[16px] font-semibold text-[var(--text-secondary)]">
        {{ resultCount }}
        <span v-if="refreshing" class="inline-flex items-center gap-1.5 rounded-pill bg-sand-100 px-2.5 py-1 text-[13px] font-bold text-[var(--text-muted)]">
          <LoaderCircle class="h-3.5 w-3.5 animate-spin" :stroke-width="2.2" />Mise à jour…
        </span>
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <select v-model="sortModel" aria-label="Trier les résultats" class="h-10 cursor-pointer rounded-pill border border-[var(--border-default)] bg-white px-4 text-[14px] font-semibold text-[var(--text-secondary)] outline-none">
          <option value="newest">Plus récents</option>
          <option value="oldest">Plus anciens</option>
          <option value="price_asc">Prix croissant</option>
          <option value="price_desc">Prix décroissant</option>
        </select>
        <FormsSegmentedControl v-model="view" :options="VIEW_TABS" size="sm" />
      </div>
    </div>

    <div v-if="pendingChanges" class="mb-4.5 flex flex-wrap items-center gap-3 rounded-md border border-info-border bg-info-bg px-3.5 py-2.5">
      <p class="m-0 flex-1 text-[14px] font-semibold text-info-fg-deep">Vos critères ont changé : les logements affichés ne les reflètent pas encore.</p>
      <CoreButton size="sm" tone="secondary" @click="search"><RefreshCw class="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" :stroke-width="2.2" />Actualiser</CoreButton>
    </div>

    <template v-if="status === 'loading' && !listings.length">
      <p v-if="applied.mode !== 'tous'" class="mb-3.5 mt-0 text-[14px] font-semibold text-[var(--text-muted)]">Tri des logements proposés en {{ applied.mode === 'nuit' ? 'séjour' : 'location' }} d'après leurs grilles tarifaires…</p>
      <div class="grid grid-cols-1 gap-[22px] sm:grid-cols-2 lg:grid-cols-3">
        <DataSkeletonCard v-for="i in 6" :key="i" :height="168" :lines="2" />
      </div>
    </template>

    <FeedbackAlertBanner v-else-if="status === 'error'" tone="danger">
      Impossible de charger les résultats pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="search">Réessayer</button>
    </FeedbackAlertBanner>

    <!-- Rien pour ces critères : les effacer, ou essayer une autre ville (la recherche en cours n'est pas reproposée). -->
    <template v-else-if="status === 'emptyFiltered' || status === 'empty'">
      <FeedbackEmptyState
        v-if="status === 'emptyFiltered'"
        :icon="SearchX"
        title="Aucun logement pour ces critères"
        :description="emptyHint"
        action-label="Effacer tous les critères"
        action-tone="secondary"
        suggest="cities"
        @action="clearAll"
      />
      <FeedbackEmptyState
        v-else
        :icon="House"
        title="Aucun logement n'est en ligne pour le moment"
        description="Vous êtes propriétaire ? Publiez votre logement : il apparaîtra dans cette recherche dès sa mise en ligne."
        action-label="Publier un logement"
        to="/louer"
        action-tone="secondary"
      />
      <!-- Rien ne correspond : dire aux propriétaires ce qu'on cherche plutôt que repartir les mains vides. -->
      <div class="mt-4 flex flex-col items-start gap-3.5 rounded-card bg-tile-sand p-5 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3">
          <Megaphone class="mt-0.5 h-5 w-5 flex-none text-tile-sand-ink" :stroke-width="1.9" aria-hidden="true" />
          <div>
            <p class="m-0 text-[16px] font-bold text-[var(--text-primary)]">Dites aux propriétaires ce que vous cherchez</p>
            <p class="mb-0 mt-1 text-[15px] leading-[1.5] text-[var(--text-muted)]">Publiez une demande de logement : ceux qui ont un bien qui vous correspond vous répondent.</p>
          </div>
        </div>
        <NuxtLink :to="{ path: '/locataire/demandes', query: { nouvelle: '1' } }" class="inline-flex min-h-11 flex-none items-center justify-center rounded-pill bg-green-900 px-5 text-[15px] font-bold text-white hover:bg-green-800">Publier une demande</NuxtLink>
      </div>
    </template>

    <template v-else>
      <!-- Carte : en tête et avec la liste en bandeau horizontal sous lg ; à droite, collante, sur grand écran. -->
      <div v-if="view === 'carte'" class="flex flex-col gap-4 transition-opacity lg:grid lg:grid-cols-2 lg:items-start lg:gap-[22px]" :class="refreshing ? 'opacity-60' : ''">
        <div class="lg:sticky lg:top-[94px] lg:order-2">
          <div class="relative isolate h-[min(58dvh,460px)] overflow-hidden rounded-card shadow-soft lg:h-[560px]">
            <MapView :markers="mapMarkers" :active-id="hoveredId" @select="onMapSelect" @hover="hoveredId = $event" />
          </div>
          <p v-if="!mapMarkers.length" class="mb-0 mt-2.5 text-[13px] text-[var(--text-faint)]">Aucune localisation disponible pour ces résultats.</p>
          <p v-else-if="approxCount" class="mb-0 mt-2.5 text-[13px] text-[var(--text-faint)]">Les zones en pointillés regroupent les logements sans emplacement exact : touchez-en une pour filtrer par ville.</p>
        </div>
        <div class="min-w-0 lg:order-1">
          <div class="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-[26px] sm:px-[26px] lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-[22px] lg:overflow-visible lg:px-0 lg:pb-0">
            <SearchPropertyCard
              v-for="item in displayItems"
              :key="item.listing.unitId"
              class="w-[78vw] max-w-[300px] flex-none snap-start lg:w-auto lg:max-w-none"
              :listing="item.listing"
              :price-suffix="item.suffix"
              :favorite="item.listing.propertyId ? favorites.isFavoriteProperty(item.listing.propertyId) : false"
              @open="openListing(item.listing)"
              @favorite="onFavorite(item.listing)"
              @hover="hoveredId = item.listing.unitId"
              @unhover="hoveredId = null"
            />
          </div>
        </div>
      </div>

      <div v-else v-reveal.stagger class="grid grid-cols-1 gap-[22px] transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" :class="refreshing ? 'opacity-60' : ''">
        <SearchPropertyCard
          v-for="item in displayItems"
          :key="item.listing.unitId"
          :listing="item.listing"
          :price-suffix="item.suffix"
          :favorite="item.listing.propertyId ? favorites.isFavoriteProperty(item.listing.propertyId) : false"
          @open="openListing(item.listing)"
          @favorite="onFavorite(item.listing)"
          @hover="hoveredId = item.listing.unitId"
          @unhover="hoveredId = null"
        />
      </div>

      <div v-if="hasMore" class="mt-[34px] flex flex-col items-center gap-2">
        <CoreButton tone="secondary" pill :disabled="loadingMore" @click="loadMore">{{ loadingMore ? 'Chargement…' : 'Afficher plus de logements' }}</CoreButton>
        <p v-if="loadMoreError" class="m-0 text-[14px] font-semibold text-danger-fg">Le chargement a échoué. Réessayez.</p>
      </div>
    </template>
  </div>
</template>
