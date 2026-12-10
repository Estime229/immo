<script setup lang="ts">
import { ArrowRight, MapPin, Search } from '@lucide/vue'
import { recentCities, suggestedCities } from '~/utils/recentActivity'
import { displayName } from '~/utils/displayName'
import { normalizeCity } from '~/utils/geo'

/**
 * Sous un écran vide (audit Airbnb, D6) : la dernière recherche à reprendre, puis quelques villes.
 * Rien n'est inventé : la recherche vient de l'activité gardée sur l'appareil (compte connecté),
 * les villes du référentiel, celles de l'activité récente d'abord.
 */
const props = withDefaults(defineProps<{ lastSearch?: boolean }>(), { lastSearch: true })

const recent = useRecentActivity()
const refData = useReferenceData()
const refCities = ref<{ name: string }[]>([])

onMounted(async () => {
  recent.load()
  try {
    refCities.value = await refData.fetchCities()
  } catch {
    // Référentiel indisponible : pas de villes, la dernière recherche reste proposée.
  }
})

const search = computed(() => (props.lastSearch ? recent.data.value.search : null))
/** Sur une recherche vide, la ville cherchée n'est pas reproposée. */
const route = useRoute()
const cities = computed(() => {
  const current = typeof route.query.city === 'string' ? normalizeCity(route.query.city) : ''
  return suggestedCities(refCities.value.filter(c => normalizeCity(c.name) !== current), recentCities(recent.data.value))
})
</script>

<template>
  <div v-if="search || cities.length" class="mx-auto mt-7 w-full max-w-[460px] border-t border-sand-200 pt-5 text-left">
    <NuxtLink
      v-if="search"
      :to="search.path"
      class="group mb-4 flex items-center gap-3 rounded-xl bg-sand-50 p-3 transition-colors hover:bg-green-50"
    >
      <span class="grid h-10 w-10 flex-none place-items-center rounded-md bg-white text-green-700"><Search class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" /></span>
      <span class="min-w-0 flex-1">
        <span class="block text-[15px] font-bold text-sand-900">Reprendre ma recherche</span>
        <span class="mt-0.5 block truncate text-[14px] text-[var(--text-muted)]">{{ [search.title, search.subtitle].filter(Boolean).join(' · ') }}</span>
      </span>
      <ArrowRight class="h-4 w-4 flex-none text-[var(--text-faint)] transition-transform group-hover:translate-x-0.5" :stroke-width="1.9" aria-hidden="true" />
    </NuxtLink>
    <template v-if="cities.length">
      <p class="mb-2.5 mt-0 text-center text-[14px] font-semibold text-[var(--text-muted)]">{{ search ? 'Ou parcourez une ville' : 'Parcourez une ville' }}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <NuxtLink
          v-for="c in cities"
          :key="c"
          :to="{ path: '/recherche', query: { city: c } }"
          class="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[14px] font-bold text-sand-900 transition-colors hover:border-green-600 hover:text-green-700"
        >
          <MapPin class="h-3.5 w-3.5 text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />{{ displayName(c) }}
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
