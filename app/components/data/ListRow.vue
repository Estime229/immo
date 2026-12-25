<script setup lang="ts">
/**
 * Ligne d'une liste : quoi et où à gauche, ce qui se passe à droite (dessous sur téléphone).
 * Toute la ligne ouvre la page de détail. À placer dans un `<ul>`.
 * La disposition suit la largeur de la ligne, pas celle de l'écran : elle tient aussi dans une colonne.
 * Slot `action` : le seul bouton d'une ligne « à faire » (à droite, dessous sur téléphone).
 * Sans `to`, rien à ouvrir : la ligne porte ses actions (`action`, et `menu` pour « … » au bout).
 * Laissé vide sur une ligne sans bouton, il garde les colonnes alignées avec les autres lignes.
 * Slot `note` : une remarque sous le titre.
 */
import { ChevronRight } from '@lucide/vue'

defineProps<{ to?: string; title: string; subtitle?: string }>()
</script>

<template>
  <li class="group @container relative flex items-center gap-3.5 border-b border-sand-200 py-3.5 last:border-b-0 has-[[aria-expanded=true]]:z-10 sm:gap-4.5">
    <div v-if="$slots.lead" class="flex-none self-start sm:self-center"><slot name="lead" /></div>
    <div class="grid min-w-0 flex-1 gap-x-5 gap-y-1 @lg:items-center" :class="$slots.action ? '@lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] @2xl:grid-cols-[minmax(0,1fr)_minmax(0,220px)_180px] @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_180px]' : '@lg:grid-cols-[minmax(0,1fr)_minmax(0,250px)] @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]'">
      <div class="min-w-0">
        <h2 class="m-0 text-[16px] font-bold leading-snug [overflow-wrap:anywhere]"><NuxtLink v-if="to" :to="to" class="text-inherit no-underline after:absolute after:inset-0 group-hover:text-green-700">{{ title }}</NuxtLink><template v-else>{{ title }}</template></h2>
        <p v-if="subtitle" class="mb-0 mt-0.5 line-clamp-2 text-[14px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{{ subtitle }}</p>
        <slot name="note" />
      </div>
      <div class="min-w-0"><slot /></div>
      <div v-if="$slots.action" class="relative z-[1] mt-2 flex justify-self-start empty:hidden @lg:mt-0 @lg:min-w-[144px] @lg:empty:flex @lg:justify-end @lg:justify-self-end"><slot name="action" /></div>
    </div>
    <div v-if="$slots.menu" class="-mr-2 flex-none self-start sm:self-center"><slot name="menu" /></div>
    <ChevronRight v-else-if="to && !$slots.action" class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
  </li>
</template>
