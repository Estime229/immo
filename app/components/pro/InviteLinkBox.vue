<script setup lang="ts">
import { Check, Copy } from '@lucide/vue'

/** Lien d'invitation à copier. Il n'est montré qu'une fois : l'API ne le relit pas. */
const props = defineProps<{ link: string }>()
const copied = ref(false)
async function copy() {
  try {
    await navigator.clipboard.writeText(props.link)
    copied.value = true
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <input :value="link" readonly aria-label="Lien d'invitation" class="h-12 min-w-0 flex-[1_1_220px] rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-3 font-mono text-[16px]" @focus="($event.target as HTMLInputElement).select()">
    <CoreButton type="button" tone="secondary" @click="copy"><span class="inline-flex items-center gap-1.5"><component :is="copied ? Check : Copy" class="h-4 w-4" :stroke-width="1.9" />{{ copied ? 'Copié' : 'Copier' }}</span></CoreButton>
  </div>
</template>
