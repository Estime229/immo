<script setup lang="ts">
import type { PropertySearchFilters } from '~/types/property'
import { mapLimited } from '~/utils/rentalMode'

/**
 * Curseur de budget avec la répartition des prix : sa taille ne dépend pas du nombre d'annonces.
 * L'API ne donne pas cette répartition : on lui demande le total sous chaque plafond (`limit: 1`),
 * soit une dizaine de requêtes, refaites seulement quand un autre filtre change. Avec du trafic,
 * ce sera à l'API de la calculer.
 */
const props = defineProps<{
  mode: 'nuit' | 'mois'
  /** Critères de la recherche, sans budget, tri ni page. */
  filters: PropertySearchFilters
  modelValue: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; commit: [] }>()

/** Plafonds resserrés là où sont la plupart des prix ; le dernier cran du curseur = sans limite. */
const STEPS = {
  nuit: [5000, 8000, 10000, 15000, 20000, 30000, 40000, 60000, 100000],
  mois: [30000, 50000, 75000, 100000, 150000, 200000, 300000, 500000, 1000000]
}
const steps = computed(() => STEPS[props.mode])

const searchApi = usePropertySearchApi()
/** Nombre de biens par tranche ; `null` tant qu'il est inconnu (le curseur marche sans les barres). */
const bars = ref<number[] | null>(null)
let seq = 0

async function loadBars() {
  const current = ++seq
  const base = { ...props.filters, limit: 1, page: 1 }
  try {
    const totals = await mapLimited([...steps.value, null], 4, async max =>
      (await searchApi.search(max === null ? base : { ...base, max_price: max })).total)
    if (current !== seq) return
    bars.value = totals.map((t, i) => Math.max(0, t - (totals[i - 1] ?? 0)))
  } catch {
    if (current === seq) bars.value = null
  }
}
onMounted(loadBars)
watch(() => JSON.stringify(props.filters), loadBars)

/** Cran du curseur le plus proche du budget (un budget venu d'un lien peut tomber entre deux). */
const position = computed(() => {
  const budget = Number(props.modelValue)
  if (!budget) return steps.value.length
  const i = steps.value.findIndex(s => s >= budget)
  return i === -1 ? steps.value.length : i
})
/** Biens au-dessus du plafond : exact seulement quand le budget tombe sur un cran. */
const above = computed(() => {
  if (!bars.value || Number(props.modelValue) !== steps.value[position.value]) return 0
  return bars.value.slice(position.value + 1).reduce((sum, n) => sum + n, 0)
})
const tallest = computed(() => Math.max(1, ...(bars.value ?? [])))
const unit = computed(() => (props.mode === 'nuit' ? 'la nuit' : 'par mois'))
const label = computed(() => (Number(props.modelValue) ? `Jusqu’à ${formatFcfa(Number(props.modelValue))} ${unit.value}` : `Tous les budgets, ${unit.value}`))

function onInput(e: Event) {
  const i = Number((e.target as HTMLInputElement).value)
  emit('update:modelValue', i >= steps.value.length ? '' : String(steps.value[i]))
}

/* Quand le graphique sort de l'écran par le haut, une barre fine le remplace sous l'en-tête. */
const root = ref<HTMLElement | null>(null)
const compact = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    compact.value = !!entry && !entry.isIntersecting && entry.boundingClientRect.top < 0
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="root" class="rounded-card bg-white px-5 py-5 shadow-soft md:px-8">
    <p class="m-0 text-center font-display text-[21px] font-extrabold tracking-[-.02em] md:text-[26px]">{{ label }}</p>
    <p v-if="above" class="mb-0 mt-1 text-center text-[14px] text-[var(--text-muted)]">{{ above }} {{ above > 1 ? 'autres' : 'autre' }} au-dessus de votre budget</p>
    <div class="mx-auto mt-3 max-w-[720px]">
      <div class="flex h-[64px] items-end gap-1 px-[11px]" aria-hidden="true">
        <span
          v-for="(n, i) in bars ?? []"
          :key="i"
          class="flex-1 rounded-t-[5px] transition-[height,background-color] duration-[var(--duration-base)]"
          :class="i <= position ? 'bg-green-600' : 'bg-sand-300'"
          :style="{ height: n ? `${Math.max(12, (n / tallest) * 100)}%` : '3px' }"
        />
      </div>
      <input type="range" class="budget-range w-full" min="0" :max="steps.length" step="1" :value="position" aria-label="Budget maximum" :aria-valuetext="label" @input="onInput" @change="emit('commit')">
      <div class="flex justify-between text-[13px] font-semibold text-[var(--text-faint)]">
        <span>{{ formatFcfa(steps[0]!) }}</span><span>Sans limite</span>
      </div>
    </div>

    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition-opacity" leave-active-class="transition-opacity">
      <div v-if="compact" class="fixed left-1/2 top-[86px] z-40 flex w-[min(92vw,620px)] -translate-x-1/2 flex-col items-center gap-x-4 rounded-[24px] bg-white px-5 py-2 shadow-lift sm:flex-row sm:rounded-pill">
        <span class="flex-none text-[14px] font-extrabold">{{ label }}</span>
        <input type="range" class="budget-range w-full min-w-0 flex-1" min="0" :max="steps.length" step="1" :value="position" aria-label="Budget maximum" :aria-valuetext="label" @input="onInput" @change="emit('commit')">
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.budget-range { height: 24px; appearance: none; background: transparent; cursor: pointer; }
.budget-range::-webkit-slider-runnable-track { height: 6px; border-radius: 999px; background: var(--color-sand-300); }
.budget-range::-moz-range-track { height: 6px; border-radius: 999px; background: var(--color-sand-300); }
.budget-range::-webkit-slider-thumb {
  appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 999px;
  background: #fff; border: 3px solid var(--color-green-700); box-shadow: 0 2px 8px rgba(26, 93, 62, 0.3);
}
.budget-range::-moz-range-thumb { width: 16px; height: 16px; border-radius: 999px; background: #fff; border: 3px solid var(--color-green-700); }
.budget-range:focus-visible { outline: 2px solid var(--color-green-300); outline-offset: 4px; border-radius: 999px; }
</style>
