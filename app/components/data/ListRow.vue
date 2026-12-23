<script setup lang="ts">
/**
 * Ligne d'une liste : quoi et où à gauche, ce qui se passe à droite (dessous sur téléphone).
 * Toute la ligne ouvre la page de détail. À placer dans un `<ul>`.
 */
import { ChevronRight } from '@lucide/vue'

defineProps<{ to: string; title: string; subtitle?: string }>()
</script>

<template>
  <li class="group relative flex items-center gap-3.5 border-b border-sand-200 py-3.5 last:border-b-0 sm:gap-4.5">
    <div v-if="$slots.lead" class="flex-none self-start sm:self-center"><slot name="lead" /></div>
    <div class="grid min-w-0 flex-1 gap-x-5 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,250px)] sm:items-center">
      <div class="min-w-0">
        <h2 class="m-0 text-[16px] font-bold leading-snug [overflow-wrap:anywhere]"><NuxtLink :to="to" class="text-inherit no-underline after:absolute after:inset-0 group-hover:text-green-700">{{ title }}</NuxtLink></h2>
        <p v-if="subtitle" class="mb-0 mt-0.5 line-clamp-2 text-[14px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{{ subtitle }}</p>
      </div>
      <div class="min-w-0"><slot /></div>
    </div>
    <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
  </li>
</template>
