<script setup lang="ts">
import { Building, ChevronRight, ImageOff, Plus, Search, X } from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import {
  LISTING_FILTER, LISTING_LABEL, PROPERTY_STATUS_LABEL, listingState, matchesPropertyQuery, monthlyRevenue, sortMedia, unitsSummary
} from '~/utils/proProperties'

definePageMeta({ layout: 'pro' })

const propertiesApi = useLandlordPropertiesApi()
const { canAct } = useVerification()
const authUser = useAuthUser()
/** L'API cache aux locataires les biens d'un propriétaire pas encore vérifié. Pour le bien d'un autre (équipe), on ne le sait pas. */
const ownerVerified = (p: { owner_id: string }) => canAct.value || p.owner_id !== authUser.value?.id
const listingOf = (p: Row) => listingState(p.units, ownerVerified(p))
const hasPending = computed(() => !canAct.value && (!items.value.length || items.value.some(p => !ownerVerified(p))))

type Row = PropertySearchResult & { is_suspended?: boolean; suspended_reason?: string | null }
const items = ref<Row[]>([])
const state = ref<'loading' | 'success' | 'error'>('loading')

async function load() {
  state.value = 'loading'
  try {
    const res = await propertiesApi.fetchMine({ limit: 100 })
    items.value = res.data as Row[]
    state.value = 'success'
  } catch {
    state.value = 'error'
  }
}
onMounted(load)

/* ---- Recherche et filtre, gardés dans l'URL (?q=, ?statut=) ---- */
const route = useRoute()
const router = useRouter()
const query = ref(String(route.query.q ?? ''))
const statusFilter = ref(String(route.query.statut ?? ''))
watch([query, statusFilter], ([q, s]) => {
  router.replace({ query: { ...route.query, q: q.trim() || undefined, statut: s || undefined } })
})
watch(() => route.query, q => {
  query.value = String(q.q ?? '')
  statusFilter.value = String(q.statut ?? '')
})
const hasFilters = computed(() => !!query.value.trim() || !!statusFilter.value)
function clearFilters() {
  query.value = ''
  statusFilter.value = ''
}

const filtered = computed(() => items.value.filter(p =>
  matchesPropertyQuery(p, query.value) &&
  (!statusFilter.value || listingOf(p) === LISTING_FILTER[statusFilter.value])
))

/** Avec quelques biens, tout tient à l'écran : la recherche et le filtre n'aident qu'à partir de là. */
const SEARCH_FROM = 6
const showSearch = computed(() => items.value.length >= SEARCH_FROM || hasFilters.value)

const VISIBILITY_TONE = { online: 'text-ok-fg', full: 'text-[var(--text-muted)]', incomplete: 'text-warn-fg', pending: 'text-warn-fg' } as const
const rows = computed(() => filtered.value.map(p => ({
  id: p.id,
  name: p.name,
  place: [p.neighborhood?.name, p.city?.name].filter(Boolean).join(', ') || 'Adresse non renseignée',
  photo: sortMedia(p.media)[0]?.url ?? null,
  units: unitsSummary(p.units),
  revenue: monthlyRevenue(p.units),
  listing: listingOf(p),
  works: p.status === 'maintenance',
  suspended: p.is_suspended ? (p.suspended_reason || 'Contactez-nous pour en savoir plus.') : null
})))
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div class="mb-4.5 flex flex-wrap items-center gap-2.5">
      <div v-if="showSearch" class="flex h-11 min-w-0 flex-[1_1_220px] items-center gap-2 rounded-pill border border-[var(--border-default)] bg-white px-4 focus-within:border-green-600 sm:max-w-[360px]">
        <Search class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" />
        <input v-model="query" type="search" aria-label="Rechercher un bien" placeholder="Nom, quartier ou ville…" class="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-[var(--text-faint)]">
      </div>
      <select v-if="showSearch" v-model="statusFilter" aria-label="Visibilité" class="h-11 cursor-pointer rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold text-sand-900 outline-none">
        <option value="">Toutes les annonces</option>
        <option v-if="hasPending" value="pas-encore-visible">{{ LISTING_LABEL.pending }}</option>
        <option value="en-ligne">{{ LISTING_LABEL.online }}</option>
        <option value="hors-recherche">{{ LISTING_LABEL.full }}</option>
        <option value="incomplet">{{ LISTING_LABEL.incomplete }}</option>
      </select>
      <button v-if="hasFilters" type="button" class="flex h-[42px] items-center gap-1.5 rounded-pill px-3 text-[14px] font-bold text-[var(--text-muted)] hover:text-danger-fg" @click="clearFilters">
        <X class="h-3.5 w-3.5" :stroke-width="1.9" /> Effacer
      </button>
      <CoreButton size="sm" class="ml-auto inline-flex items-center gap-1.5" @click="navigateTo('/pro/biens/ajouter')">
        <Plus class="h-4 w-4" :stroke-width="1.9" />Ajouter un bien
      </CoreButton>
    </div>

    <ProVisibilityNotice v-if="state === 'success' && hasPending" class="mb-4.5" />

    <div v-if="state === 'loading'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger vos biens pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="!items.length" :icon="Building" title="Vous n'avez pas encore de bien" :text="`Ajoutez votre premier bien : le bâtiment, quelques photos et un logement avec son prix. ${canAct ? 'L\'annonce est en ligne dès la fin du formulaire.' : 'L\'annonce sera en ligne une fois votre identité validée.'}`">
      <CoreButton class="inline-flex items-center gap-1.5" @click="navigateTo('/pro/biens/ajouter')">Ajouter un bien</CoreButton>
    </ProEmptyPanel>

    <div v-else-if="!filtered.length" class="rounded-md border border-dashed border-[var(--border-default)] bg-white px-4 py-10 text-center text-[15px] text-[var(--text-muted)]">
      <p class="m-0">Aucun bien ne correspond à cette recherche.</p>
      <button type="button" class="mt-2 font-bold text-green-700 underline" @click="clearFilters">Effacer la recherche et le filtre</button>
    </div>

    <!-- Une ligne par bien : lequel, où, et ce qui s'y passe. Toute la ligne ouvre la fiche. -->
    <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
      <li v-for="p in rows" :key="p.id" class="group relative flex items-center gap-3.5 border-b border-sand-200 py-3.5 last:border-b-0 sm:gap-4.5" data-testid="property-card">
        <span class="grid h-[68px] w-[84px] flex-none place-items-center self-start overflow-hidden rounded-md bg-sand-200 sm:h-[72px] sm:w-[96px]">
          <img v-if="p.photo" :src="p.photo" alt="" loading="lazy" class="h-full w-full object-cover">
          <ImageOff v-else class="h-5 w-5 text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
        </span>
        <div class="grid min-w-0 flex-1 gap-x-5 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,250px)] sm:items-center xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div class="min-w-0">
            <h2 class="m-0 text-[16px] font-bold leading-snug [overflow-wrap:anywhere]"><NuxtLink :to="`/pro/biens/fiche?id=${p.id}`" class="text-inherit no-underline after:absolute after:inset-0 group-hover:text-green-700">{{ p.name }}</NuxtLink></h2>
            <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ p.place }}</p>
          </div>
          <div class="min-w-0">
            <p class="m-0 text-[15px]">{{ p.units }}<template v-if="p.works"> · {{ PROPERTY_STATUS_LABEL.maintenance }}</template></p>
            <p class="mb-0 mt-0.5 text-[14px]">
              <template v-if="p.suspended"><strong class="text-danger-fg">Suspendu par Ekaaro</strong></template>
              <!-- Sans logement, le bien n'apparaît nulle part : la ligne propose directement d'en ajouter un. -->
              <NuxtLink v-else-if="p.listing === 'incomplete'" :to="{ path: '/pro/biens/fiche', query: { id: p.id, ajout: 'logement' } }" class="relative z-[1] inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-green-700"><Plus class="h-4 w-4" :stroke-width="2" aria-hidden="true" />Ajouter un logement</NuxtLink>
              <span v-else :class="VISIBILITY_TONE[p.listing]"><template v-if="p.revenue">{{ formatFcfaShort(p.revenue) }} / mois · </template>{{ LISTING_LABEL[p.listing] }}</span>
            </p>
          </div>
          <p v-if="p.suspended" class="m-0 text-[14px] text-danger-fg-deep sm:col-span-2">{{ p.suspended }}</p>
        </div>
        <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
      </li>
    </ul>
  </div>
</template>
