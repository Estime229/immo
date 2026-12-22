<script setup lang="ts">
import { ChevronDown, Lightbulb } from '@lucide/vue'
import { hintForPath } from '~/utils/guideHints'

/**
 * Conseil de la page courante, monté une fois par layout au-dessus du contenu. Replié : affiché
 * d'office dans un encadré bleu, il repoussait le contenu de chaque page vers le bas.
 */
const route = useRoute()
const hint = computed(() => hintForPath(route.path))
</script>

<template>
  <details v-if="hint" :key="hint.key" class="group -mt-3 mb-3 text-[15px] text-[var(--text-secondary)]">
    <summary class="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
      <Lightbulb class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Bon à savoir
      <ChevronDown class="h-4 w-4 transition-transform group-open:rotate-180" :stroke-width="1.9" aria-hidden="true" />
    </summary>
    <p class="mb-2 mt-0 max-w-[720px] leading-[1.55]">{{ hint.text }}</p>
  </details>
</template>
