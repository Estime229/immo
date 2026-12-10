<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { buildSearchQuery, digitsOnly, draftFromQuery, mergeSearchQuery, type SearchDraft, type SearchRentalMode } from '~/utils/searchPill'
import { displayName } from '~/utils/displayName'

/**
 * Pilule de recherche de l'en-tête sur grand écran (pendant de la pilule mobile + SearchSheet,
 * la feuille du bas étant masquée à partir de `lg`). Repliée : un résumé en trois segments
 * (où · budget · offre). Un clic la déplie en panneau, avec les mêmes champs et les mêmes
 * paramètres d'URL que la feuille mobile et la barre de l'accueil : q, city, budget, mode.
 * Depuis /recherche, les autres critères en cours (chambres, eau, tri, vue…) sont gardés.
 */
const route = useRoute()
const refData = useReferenceData()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const whereInput = ref<HTMLInputElement | null>(null)
const draft = reactive<SearchDraft>({ q: '', city: '', budget: '', mode: 'tous' })
const cities = ref<{ id: string; name: string }[]>([])

const MODES: { key: SearchRentalMode; label: string; unit: string }[] = [
  { key: 'tous', label: 'Tous', unit: '' },
  { key: 'nuit', label: 'Séjour', unit: 'à la nuit' },
  { key: 'mois', label: 'Location', unit: 'au mois' }
]
const MODE_LABEL: Record<SearchRentalMode, string> = { tous: '', nuit: 'Séjour', mois: 'Location' }

/** Même cookie que l'accueil et la feuille mobile : une recherche lancée d'ici montre les mêmes logements que la page. */
const rentalChoice = useCookie<string | null>('immo_rental_mode', { default: () => null, readonly: true })
/** /recherche a son propre sélecteur nuit / mois : pas de second contrôle ici, et le mode affiché est conservé. */
const onSearchPage = computed(() => route.path === '/recherche')

/** Critères en cours (sur /recherche seulement), pour le résumé replié. */
const current = computed<SearchDraft | null>(() => {
  if (!onSearchPage.value) return null
  const d = draftFromQuery(route.query)
  return { ...d, city: displayName(d.city) }
})
const segWhere = computed(() => [current.value?.city, current.value?.q].filter(Boolean).join(' · ') || 'Où ?')
const segBudget = computed(() => (current.value?.budget ? `≤ ${Number(current.value.budget).toLocaleString('fr-FR')} F` : 'Budget'))
const segMode = computed(() => (current.value && current.value.mode !== 'tous' ? MODE_LABEL[current.value.mode] : 'Séjour ou location'))

const budgetDisplay = computed(() => (draft.budget ? Number(draft.budget).toLocaleString('fr-FR') : ''))
function onBudgetInput(e: Event) {
  draft.budget = digitsOnly((e.target as HTMLInputElement).value)
}

async function openPanel() {
  const remembered: SearchRentalMode = rentalChoice.value === 'nuit' || rentalChoice.value === 'mois' ? rentalChoice.value : 'tous'
  Object.assign(draft, onSearchPage.value ? draftFromQuery(route.query) : { q: '', city: '', budget: '', mode: remembered })
  open.value = true
  nextTick(() => whereInput.value?.focus())
  if (!cities.value.length) {
    try {
      cities.value = await refData.fetchCities()
    } catch {
      // Sans la liste, « Toutes les villes » reste le seul choix — la recherche fonctionne quand même.
    }
  }
}

function reset() {
  Object.assign(draft, { q: '', city: '', budget: '', mode: onSearchPage.value ? draft.mode : 'tous' })
}

function submit() {
  open.value = false
  navigateTo({ path: '/recherche', query: onSearchPage.value ? mergeSearchQuery(route.query, draft) : buildSearchQuery(draft) })
}

/* Fermeture : clic hors de la pilule, Échap, ou changement de page. */
function onPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKey)
})
watch(() => route.fullPath, () => { open.value = false })
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="flex h-12 items-center rounded-pill border border-[var(--border-default)] bg-white pl-5 pr-1.5 shadow-card transition-shadow duration-[var(--duration-base)] hover:shadow-raised"
      :class="open ? 'shadow-raised' : ''"
      :aria-expanded="open"
      aria-label="Rechercher un logement"
      @click="open ? (open = false) : openPanel()"
    >
      <span class="max-w-[170px] truncate text-[15px] font-bold" :class="current?.city || current?.q ? 'text-[var(--text-primary)]' : 'text-sand-900'">{{ segWhere }}</span>
      <span class="mx-3.5 h-5 w-px flex-none bg-sand-300" />
      <span class="hidden truncate text-[15px] xl:inline" :class="current?.budget ? 'font-bold text-[var(--text-primary)]' : 'font-semibold text-[var(--text-muted)]'">{{ segBudget }}</span>
      <span class="mx-3.5 hidden h-5 w-px flex-none bg-sand-300 xl:block" />
      <span class="truncate text-[15px]" :class="current && current.mode !== 'tous' ? 'font-bold text-[var(--text-primary)]' : 'font-semibold text-[var(--text-muted)]'">{{ segMode }}</span>
      <span class="ml-3.5 grid h-9 w-9 flex-none place-items-center rounded-pill bg-[image:var(--action-primary)] text-white"><LayoutNavIcon name="search" :size="17" /></span>
    </button>

    <form
      v-if="open"
      class="absolute left-1/2 top-[calc(100%+10px)] z-50 w-[min(680px,calc(100vw-48px))] -translate-x-1/2 animate-[im-rise_.2s_ease_both] rounded-3xl border border-[var(--border-subtle)] bg-white p-4 shadow-panel"
      @submit.prevent="submit"
    >
      <div v-if="!onSearchPage" class="mx-auto mb-3 grid max-w-[420px] grid-cols-3 gap-1 rounded-pill bg-sand-200 p-1" role="radiogroup" aria-label="Séjour ou location">
        <button
          v-for="m in MODES"
          :key="m.key"
          type="button"
          role="radio"
          :aria-checked="draft.mode === m.key"
          class="flex flex-col items-center justify-center rounded-pill py-1.5 text-[14px] font-bold leading-tight transition-all duration-[var(--duration-base)]"
          :class="draft.mode === m.key ? 'bg-white text-green-800 shadow-card' : 'text-[var(--text-secondary)]'"
          @click="draft.mode = m.key"
        >
          <span>{{ m.label }}</span>
          <span v-if="m.unit" class="text-[13px] font-semibold opacity-75">{{ m.unit }}</span>
        </button>
      </div>

      <div class="flex items-stretch rounded-2xl border border-[var(--border-default)] bg-white">
        <label class="flex flex-[1.5] cursor-text flex-col justify-center rounded-l-2xl px-4 py-2.5 transition-colors focus-within:bg-sand-100">
          <span class="text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Où</span>
          <input ref="whereInput" v-model="draft.q" type="search" enterkeyhint="search" placeholder="Quartier, type de logement…" class="mt-0.5 w-full border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-faint)]">
        </label>
        <span class="my-2.5 w-px bg-sand-300" />
        <label class="relative flex flex-1 flex-col justify-center px-4 py-2.5 transition-colors focus-within:bg-sand-100">
          <span class="text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Ville</span>
          <select v-model="draft.city" class="mt-0.5 w-full cursor-pointer appearance-none border-0 bg-transparent pr-5 text-[16px] font-semibold text-[var(--text-primary)] outline-none">
            <option value="">Toutes les villes</option>
            <option v-for="c in cities" :key="c.id" :value="c.name">{{ displayName(c.name) }}</option>
          </select>
          <ChevronDown class="pointer-events-none absolute bottom-3.5 right-3.5 h-4 w-4 text-[var(--text-faint)]" :stroke-width="1.9" />
        </label>
        <span class="my-2.5 w-px bg-sand-300" />
        <label class="flex flex-1 cursor-text flex-col justify-center rounded-r-2xl px-4 py-2.5 transition-colors focus-within:bg-sand-100">
          <span class="text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Budget max</span>
          <span class="mt-0.5 flex items-baseline gap-1.5">
            <input :value="budgetDisplay" inputmode="numeric" placeholder="Peu importe" aria-label="Budget maximum en FCFA" class="w-full min-w-0 border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-faint)]" @input="onBudgetInput">
            <span v-if="draft.budget" class="text-[13px] font-bold text-[var(--text-muted)]">FCFA</span>
          </span>
        </label>
      </div>

      <div class="mt-3.5 flex items-center justify-between">
        <button type="button" class="px-2 py-2 text-[15px] font-bold text-sand-900 underline underline-offset-4" @click="reset">Effacer</button>
        <button type="submit" class="flex items-center gap-2.5 rounded-pill bg-[image:var(--action-primary)] px-7 py-3 text-[16px] font-bold text-white shadow-action transition-transform hover:scale-[1.03]">
          <LayoutNavIcon name="search" :size="18" />Rechercher
        </button>
      </div>
    </form>
  </div>
</template>
