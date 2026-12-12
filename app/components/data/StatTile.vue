<script setup lang="ts">
import type { Component } from 'vue'

/**
 * Chiffre clé sur tuile pastel, sur le modèle des Finances de Veep : intitulé en capitales,
 * pictogramme dans une pastille blanche, valeur en grand, unité et précision en petit.
 * Cliquable quand `to` est fourni (la tuile mène à la page qui détaille le chiffre).
 */
export type StatTileTone = 'green' | 'clay' | 'sky' | 'sun' | 'rose' | 'sand'

const props = withDefaults(defineProps<{
  label: string
  /** Valeur déjà formatée (espaces des milliers, « % »…). */
  value: string
  /** Unité en petit après la valeur : « FCFA ». */
  unit?: string
  hint?: string
  icon: Component
  tone?: StatTileTone
  to?: string
  /** Colonne étroite (fiche d'un bien) : marges, pastille et valeur plus petites. */
  compact?: boolean
}>(), { tone: 'green', unit: undefined, hint: undefined, to: undefined, compact: false })

const TONES: Record<StatTileTone, { bg: string; ink: string }> = {
  green: { bg: 'bg-tile-green', ink: 'text-tile-green-ink' },
  clay: { bg: 'bg-tile-clay', ink: 'text-tile-clay-ink' },
  sky: { bg: 'bg-tile-sky', ink: 'text-tile-sky-ink' },
  sun: { bg: 'bg-tile-sun', ink: 'text-tile-sun-ink' },
  rose: { bg: 'bg-tile-rose', ink: 'text-tile-rose-ink' },
  sand: { bg: 'bg-tile-sand', ink: 'text-tile-sand-ink' }
}
const look = computed(() => TONES[props.tone])
const NuxtLinkComponent = resolveComponent('NuxtLink')
</script>

<template>
  <component
    :is="to ? NuxtLinkComponent : 'div'"
    :to="to"
    class="relative block min-w-0 overflow-hidden"
    :class="[look.bg, compact ? 'rounded-2xl p-3.5' : 'rounded-card p-4 sm:p-5', to ? 'transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-0.5 hover:shadow-soft' : '']"
  >
    <!-- Forme décorative en fond, comme les tuiles de Veep. -->
    <span aria-hidden="true" class="pointer-events-none absolute -bottom-12 -right-10 h-36 w-36 rounded-full bg-white/30" />
    <div class="relative flex items-start justify-between gap-2.5">
      <p class="m-0 min-w-0 font-black uppercase leading-[1.3] tracking-label" :class="[look.ink, compact ? 'text-[12px]' : 'text-[12px] sm:text-[13px]']">{{ label }}</p>
      <span class="grid flex-none place-items-center rounded-full bg-white" :class="[look.ink, compact ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10']">
        <component :is="icon" :class="compact ? 'h-4 w-4' : 'h-[18px] w-[18px]'" :stroke-width="2" aria-hidden="true" />
      </span>
    </div>
    <p class="relative mb-0 truncate font-mono font-extrabold leading-none tracking-[-.03em] text-[var(--text-primary)]" :class="compact ? 'mt-2 text-[22px]' : 'mt-2 text-[24px] sm:mt-3 sm:text-[30px]'">
      {{ value }}<span v-if="unit" class="ml-1.5 text-[13px] font-bold tracking-normal text-[var(--text-muted)] sm:text-[14px]">{{ unit }}</span>
    </p>
    <p v-if="hint" class="relative mb-0 mt-2 text-[13px] leading-[1.35] text-[var(--text-secondary)]">{{ hint }}</p>
  </component>
</template>
