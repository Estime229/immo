<script setup lang="ts">
import { ArrowRight, BedDouble, BellRing, Check, Home, Megaphone } from '@lucide/vue'
import type { Journey } from '~/utils/tenantJourneys'

/**
 * Une démarche de « Mes démarches » : le logement, la frise de ses étapes, une phrase qui dit où
 * l'on en est, et le bouton de la prochaine action s'il y en a une. `compact` (démarches terminées) :
 * sans frise ni bouton.
 */
const props = withDefaults(defineProps<{ journey: Journey; compact?: boolean }>(), { compact: false })

const KIND = {
  location: { label: 'Location', icon: Home, bg: 'bg-green-50 text-green-700' },
  sejour: { label: 'Séjour', icon: BedDouble, bg: 'bg-info-bg text-info-fg-deep' },
  demande: { label: 'Demande de logement', icon: Megaphone, bg: 'bg-sand-200 text-[var(--text-secondary)]' },
  attente: { label: "Liste d'attente", icon: BellRing, bg: 'bg-warn-bg text-warn-fg' }
} as const
const kind = computed(() => KIND[props.journey.kind])
const showsAction = computed(() => !!props.journey.action && !props.compact)

const STATUS_TONE = {
  ok: 'text-green-800',
  warn: 'text-warn-fg-deep',
  info: 'text-info-fg-deep',
  neutral: 'text-[var(--text-secondary)]'
} as const
</script>

<template>
  <article class="rounded-2xl border border-[var(--border-subtle)] bg-white p-4.5 sm:p-5">
    <div class="flex items-start gap-3.5">
      <span class="grid h-11 w-11 flex-none place-items-center rounded-pill" :class="kind.bg">
        <component :is="kind.icon" class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="m-0 text-[13px] font-bold uppercase tracking-label text-[var(--text-faint)]">{{ kind.label }}</p>
        <h3 class="m-0 mt-0.5 text-[16px] font-bold leading-snug [overflow-wrap:anywhere]">{{ journey.title }}</h3>
        <p v-if="journey.subtitle" class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ journey.subtitle }}</p>
      </div>
    </div>

    <!-- Frise : une pastille par étape, reliées par un trait ; l'étape en cours en gras. -->
    <ol v-if="!compact && journey.steps.length" class="m-0 mt-4 grid list-none p-0" :style="{ gridTemplateColumns: `repeat(${journey.steps.length}, minmax(0, 1fr))` }" aria-label="Étapes">
      <li v-for="(s, i) in journey.steps" :key="s.label" class="relative flex flex-col items-center text-center" :aria-current="s.state === 'current' ? 'step' : undefined">
        <span v-if="i > 0" class="absolute right-1/2 top-[11px] h-0.5 w-full" :class="s.state === 'done' || s.state === 'current' ? 'bg-green-600' : 'bg-sand-300'" aria-hidden="true" />
        <span
          class="relative z-[1] grid h-6 w-6 place-items-center rounded-pill"
          :class="{
            'bg-green-600 text-white': s.state === 'done',
            'border-2 border-green-600 bg-white': s.state === 'current',
            'border-2 border-sand-300 bg-white': s.state === 'todo',
            'border-2 border-dashed border-sand-300 bg-white': s.state === 'skipped'
          }"
          aria-hidden="true"
        >
          <Check v-if="s.state === 'done'" class="h-3.5 w-3.5" :stroke-width="3" />
          <span v-else-if="s.state === 'current'" class="h-2.5 w-2.5 rounded-pill bg-green-600" />
        </span>
        <span
          class="mt-1.5 px-0.5 text-[13px] leading-tight"
          :class="s.state === 'current' ? 'font-bold text-[var(--text-primary)]' : s.state === 'done' ? 'text-[var(--text-secondary)]' : 'text-[var(--text-faint)]'"
        >{{ s.label }}<span v-if="s.state === 'skipped'" class="sr-only"> (étape sautée)</span><span v-else-if="s.state === 'done'" class="sr-only"> (faite)</span></span>
      </li>
    </ol>

    <p class="mb-0 mt-3.5 text-[15px] font-semibold leading-[1.45]" :class="STATUS_TONE[journey.tone]">{{ journey.status }}</p>

    <div class="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
      <NuxtLink
        v-if="showsAction"
        :to="journey.action!.to"
        class="inline-flex min-h-12 w-full items-center justify-center rounded-pill bg-[image:var(--action-primary)] px-6 text-[15px] font-bold text-white shadow-action sm:w-auto"
      >{{ journey.action!.label }}</NuxtLink>
      <!-- Pas de second lien vers la même page que le bouton (liste d'attente : le bouton est déjà l'annonce). -->
      <NuxtLink v-if="!showsAction || journey.action!.to !== journey.to" :to="journey.to" class="inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-green-700">
        {{ journey.kind === 'attente' ? "Voir l'annonce" : 'Voir le détail' }} <ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
      </NuxtLink>
    </div>
  </article>
</template>
