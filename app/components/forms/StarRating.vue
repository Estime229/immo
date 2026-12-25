<script setup lang="ts">
import { Star } from '@lucide/vue'

/** Note de 1 à 5 : on touche une étoile. `0` : pas encore de note. */
const model = defineModel<number>({ required: true })
defineProps<{ label: string }>()
const WORD = ['', 'Très déçu', 'Déçu', 'Correct', 'Bien', 'Très bien']
</script>

<template>
  <div>
    <p class="mb-1.5 mt-0 text-[14px] font-bold">{{ label }}</p>
    <div class="flex items-center gap-3">
      <div class="-ml-1.5 flex" role="radiogroup" :aria-label="label">
        <button v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="n === model" :aria-label="`${n} sur 5 : ${WORD[n]}`" class="grid h-11 w-11 place-items-center rounded-pill" @click="model = n">
          <Star class="h-7 w-7" :class="n <= model ? 'fill-current text-clay-500' : 'text-sand-300'" :stroke-width="1.6" aria-hidden="true" />
        </button>
      </div>
      <span class="text-[15px] text-[var(--text-muted)]" aria-hidden="true">{{ WORD[model] }}</span>
    </div>
  </div>
</template>
