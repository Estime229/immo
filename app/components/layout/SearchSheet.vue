<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { buildSearchQuery, digitsOnly, draftFromQuery, mergeSearchQuery, type SearchRentalMode, type SearchDraft } from '~/utils/searchPill'
import { displayName } from '~/utils/displayName'

/**
 * Recherche plein écran ouverte depuis la pilule de l'en-tête mobile. Mène à
 * `/recherche` avec les mêmes paramètres que la barre de l'accueil (q, city,
 * budget) plus `mode` (nuit/mois), déjà lu par cette page. Depuis /recherche,
 * les autres critères en cours (chambres, eau, tri, vue…) sont gardés.
 */
const open = defineModel<boolean>('open', { required: true })

const route = useRoute()
const refData = useReferenceData()

const draft = reactive<SearchDraft>({ q: '', city: '', budget: '', mode: 'tous' })
const cities = ref<{ id: string; name: string }[]>([])

/** Nom de l'offre, puis l'unité de prix en dessous : « Séjour · à la nuit » ne tient pas sur une ligne dans un tiers de 390 px. */
const MODES: { key: SearchRentalMode; label: string; unit: string }[] = [
  { key: 'tous', label: 'Tous', unit: '' },
  { key: 'nuit', label: 'Séjour', unit: 'à la nuit' },
  { key: 'mois', label: 'Location', unit: 'au mois' }
]

/**
 * Mode nuit / mois choisi sur l'accueil (même cookie que `pages/index.vue`) : la feuille part de
 * ce choix au lieu de « Tous », pour qu'une recherche lancée depuis l'accueil montre les mêmes
 * logements que la page.
 */
const rentalChoice = useCookie<string | null>('immo_rental_mode', { default: () => null, readonly: true })
/**
 * Sur /recherche, la page a déjà son propre sélecteur de mode, visible au-dessus des résultats :
 * la feuille ne le répète pas (un seul contrôle nuit / mois par écran) et garde le mode affiché.
 */
const onSearchPage = computed(() => route.path === '/recherche')

/** À chaque ouverture : on repart de la recherche affichée (si l'on est sur /recherche), sinon d'un formulaire vide. */
watch(open, async isOpen => {
  if (!isOpen) return
  const remembered: SearchRentalMode = rentalChoice.value === 'nuit' || rentalChoice.value === 'mois' ? rentalChoice.value : 'tous'
  Object.assign(draft, onSearchPage.value ? draftFromQuery(route.query) : { q: '', city: '', budget: '', mode: remembered })
  if (!cities.value.length) {
    try {
      cities.value = await refData.fetchCities()
    } catch {
      // Sans la liste, le champ Ville propose « Toutes » seulement — la recherche reste possible.
    }
  }
})

function onBudgetInput(e: Event) {
  draft.budget = digitsOnly((e.target as HTMLInputElement).value)
}
const budgetDisplay = computed(() => (draft.budget ? Number(draft.budget).toLocaleString('fr-FR') : ''))

function reset() {
  // Sur /recherche, le mode n'est pas affiché ici : « Effacer » ne doit pas le changer en douce.
  Object.assign(draft, { q: '', city: '', budget: '', mode: onSearchPage.value ? draft.mode : 'tous' })
}

function submit() {
  open.value = false
  navigateTo({ path: '/recherche', query: route.path === '/recherche' ? mergeSearchQuery(route.query, draft) : buildSearchQuery(draft) })
}
</script>

<template>
  <LayoutBottomSheet v-model:open="open" title="Rechercher un logement">
    <form class="flex flex-col gap-3 pt-1" @submit.prevent="submit">
      <div v-if="!onSearchPage" class="grid grid-cols-3 gap-1 rounded-pill bg-sand-200 p-1" role="radiogroup" aria-label="Séjour ou location">
        <button
          v-for="m in MODES"
          :key="m.key"
          type="button"
          role="radio"
          :aria-checked="draft.mode === m.key"
          class="flex flex-col items-center justify-center rounded-pill py-2 text-[15px] font-bold leading-tight transition-all duration-[var(--duration-base)]"
          :class="draft.mode === m.key ? 'bg-white text-green-800 shadow-card' : 'text-[var(--text-secondary)]'"
          @click="draft.mode = m.key"
        >
          <span>{{ m.label }}</span>
          <span v-if="m.unit" class="text-[13px] font-semibold opacity-75">{{ m.unit }}</span>
        </button>
      </div>

      <label class="block rounded-2xl border border-[var(--border-subtle)] bg-white px-4 py-3 shadow-hairline transition-colors focus-within:border-green-600">
        <span class="block text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Où</span>
        <input v-model="draft.q" type="search" enterkeyhint="search" placeholder="Quartier, type de logement…" class="mt-1 w-full border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-faint)]">
      </label>

      <label class="relative block rounded-2xl border border-[var(--border-subtle)] bg-white px-4 py-3 shadow-hairline transition-colors focus-within:border-green-600">
        <span class="block text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Ville</span>
        <select v-model="draft.city" class="mt-1 w-full cursor-pointer appearance-none border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none">
          <option value="">Toutes les villes</option>
          <option v-for="c in cities" :key="c.id" :value="c.name">{{ displayName(c.name) }}</option>
        </select>
        <ChevronDown class="pointer-events-none absolute bottom-3.5 right-4 h-4 w-4 text-[var(--text-faint)]" :stroke-width="1.9" />
      </label>

      <label class="block rounded-2xl border border-[var(--border-subtle)] bg-white px-4 py-3 shadow-hairline transition-colors focus-within:border-green-600">
        <span class="block text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Budget max</span>
        <span class="mt-1 flex items-baseline gap-1.5">
          <input :value="budgetDisplay" inputmode="numeric" placeholder="Peu importe" class="w-full border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-faint)]" @input="onBudgetInput">
          <span v-if="draft.budget" class="text-[14px] font-bold text-[var(--text-muted)]">FCFA</span>
        </span>
      </label>

      <div class="mt-2 flex items-center gap-3">
        <button type="button" class="px-2 py-3 text-[16px] font-bold text-sand-900 underline underline-offset-4" @click="reset">Effacer</button>
        <button type="submit" class="flex flex-1 items-center justify-center gap-2.5 rounded-pill bg-[image:var(--action-primary)] py-3.5 text-[16px] font-bold text-white shadow-action transition-transform active:scale-[.98]">
          <LayoutNavIcon name="search" :size="19" />
          Rechercher
        </button>
      </div>
    </form>
  </LayoutBottomSheet>
</template>
