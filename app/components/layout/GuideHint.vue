<script setup lang="ts">
import { Lightbulb } from '@lucide/vue'

/**
 * Conseil court (deux phrases au plus) : `<LayoutGuideHint id="…">texte</LayoutGuideHint>`.
 * Avec `id`, un bouton « Compris » le ferme pour de bon (réaffichable depuis la page Aide) ;
 * sans `id`, il reste affiché.
 */
const props = defineProps<{ id?: string }>()
const hints = useSeenHints()
const hidden = computed(() => !!props.id && hints.isSeen(props.id))
</script>

<template>
  <aside v-if="!hidden" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-info-border bg-info-bg py-2 pl-3.5 pr-2 text-[15px] leading-[1.5] text-info-fg-deep" role="note">
    <span class="flex min-w-0 flex-1 basis-[240px] items-start gap-2.5">
      <Lightbulb class="mt-[3px] h-4 w-4 flex-none" :stroke-width="1.9" aria-hidden="true" />
      <span class="min-w-0"><slot /></span>
    </span>
    <button v-if="id" type="button" class="ml-auto min-h-11 flex-none rounded-pill px-3.5 text-[14px] font-bold text-info-fg-deep underline underline-offset-4 hover:bg-white/60" @click="hints.markSeen(id)">Compris</button>
  </aside>
</template>
