<script setup lang="ts">
import { ArrowRight, ChevronDown, Search } from '@lucide/vue'
import { buildSearchQuery, draftFromQuery, mergeSearchQuery, type SearchRentalMode } from '~/utils/searchPill'
import { displayName } from '~/utils/displayName'

/**
 * Barre de recherche de l'île de navigation (SiteHeader) sur grand écran : un vrai champ toujours
 * ouvert (quoi), la ville, et une flèche ronde pour lancer. Mêmes paramètres d'URL que la feuille
 * mobile et l'accueil (q, city, mode) ; le budget et les autres critères se règlent sur /recherche,
 * où ils sont gardés quand on relance d'ici.
 */
const route = useRoute()
const refData = useReferenceData()

const q = ref('')
const city = ref('')
const cities = ref<{ id: string; name: string }[]>([])

/** Même cookie que l'accueil et la feuille mobile : une recherche lancée d'ici suit le mode choisi sur la page. */
const rentalChoice = useCookie<string | null>('immo_rental_mode', { default: () => null, readonly: true })
const onSearchPage = computed(() => route.path === '/recherche')

/** Sur /recherche, le champ reprend la recherche en cours ; ailleurs, il repart vide. */
function syncFromRoute() {
  const d = onSearchPage.value ? draftFromQuery(route.query) : null
  q.value = d?.q ?? ''
  city.value = d?.city ?? ''
}
watch(() => route.fullPath, syncFromRoute, { immediate: true })

onMounted(async () => {
  try {
    cities.value = await refData.fetchCities()
  } catch {
    // Sans la liste, « Toutes les villes » reste le seul choix — la recherche fonctionne quand même.
  }
})

/** Une ville de l'URL absente du référentiel (lien ancien) reste sélectionnable plutôt que d'être effacée. */
const cityOptions = computed(() => (city.value && !cities.value.some(c => c.name === city.value) ? [{ id: city.value, name: city.value }, ...cities.value] : cities.value))

function submit() {
  if (onSearchPage.value) {
    const current = draftFromQuery(route.query)
    navigateTo({ path: '/recherche', query: mergeSearchQuery(route.query, { ...current, q: q.value, city: city.value }) })
    return
  }
  const mode: SearchRentalMode = rentalChoice.value === 'nuit' || rentalChoice.value === 'mois' ? rentalChoice.value : 'tous'
  navigateTo({ path: '/recherche', query: buildSearchQuery({ q: q.value, city: city.value, budget: '', mode }) })
}
</script>

<template>
  <form
    role="search"
    class="flex h-[46px] w-full items-center rounded-pill bg-white pl-4 pr-1"
    @submit.prevent="submit"
  >
    <Search class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="2" aria-hidden="true" />
    <input
      v-model="q"
      type="search"
      enterkeyhint="search"
      placeholder="Quartier, studio, villa…"
      aria-label="Que cherchez-vous ?"
      class="h-full min-w-0 flex-1 border-0 bg-transparent pl-3 text-[15px] font-semibold text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-faint)]"
    >
    <span class="mx-1 h-6 w-px flex-none bg-sand-300" aria-hidden="true" />
    <label class="relative flex h-full flex-none items-center">
      <span class="sr-only">Ville</span>
      <select
        v-model="city"
        class="h-full max-w-[150px] cursor-pointer appearance-none truncate border-0 bg-transparent pl-3 pr-8 text-[14.5px] font-bold text-[var(--text-primary)] outline-none"
      >
        <option value="">Toutes les villes</option>
        <option v-for="c in cityOptions" :key="c.id" :value="c.name">{{ displayName(c.name) }}</option>
      </select>
      <ChevronDown class="pointer-events-none absolute right-2.5 h-4 w-4 text-[var(--text-muted)]" :stroke-width="2" aria-hidden="true" />
    </label>
    <button
      type="submit"
      class="ml-1 grid h-[38px] w-[38px] flex-none place-items-center rounded-pill bg-green-900 text-white transition-transform duration-[var(--duration-fast)] hover:scale-105"
      aria-label="Rechercher"
    >
      <ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
    </button>
  </form>
</template>
