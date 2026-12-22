<script setup lang="ts">
import { Home, MapPin } from '@lucide/vue'

/**
 * Le logement loué ou réservé, sur l'accueil du locataire : grande photo et état posé dessus,
 * puis logement, lieu, loyer ou dates. Photo au-dessus sur téléphone, à gauche dès 576 px
 * de large (le parent porte `@container`). Le slot `actions` reste hors du lien.
 */
const props = defineProps<{
  to: string
  title: string
  /** « Résidence Lumière · Cadjèhoun, Cotonou » */
  place?: string
  /** `undefined` : photo en cours de chargement ; `null` : pas de photo. */
  photoUrl?: string | null
  badge?: string
  badgeTone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'info'
}>()

const photoState = computed(() => (props.photoUrl === undefined ? 'loading' : props.photoUrl ? 'photo' : 'none'))
</script>

<template>
  <article class="flex min-w-0 flex-col overflow-hidden rounded-card bg-white shadow-soft @xl:flex-row">
    <NuxtLink :to="to" class="relative block h-[168px] flex-none overflow-hidden bg-sand-200 @xl:h-auto @xl:min-h-[200px] @xl:w-[280px]" tabindex="-1" aria-hidden="true">
      <img v-if="photoState === 'photo'" :src="photoUrl!" alt="" class="absolute inset-0 h-full w-full object-cover">
      <Home v-else-if="photoState === 'none'" class="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 text-sand-500" :stroke-width="1.6" />
    </NuxtLink>
    <div class="flex min-w-0 flex-1 flex-col p-5">
      <CoreBadge v-if="badge" :tone="badgeTone ?? 'neutral'" class="mb-2.5 self-start">{{ badge }}</CoreBadge>
      <NuxtLink :to="to" class="text-[18px] font-bold leading-snug text-inherit no-underline [overflow-wrap:anywhere] hover:text-green-700">{{ title }}</NuxtLink>
      <p v-if="place" class="mb-0 mt-1 flex items-center gap-1 text-[14px] text-[var(--text-muted)]">
        <MapPin class="h-3.5 w-3.5 flex-none" :stroke-width="1.9" aria-hidden="true" />
        <span class="truncate">{{ place }}</span>
      </p>
      <div class="mt-2.5"><slot /></div>
      <div v-if="$slots.actions" class="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1 pt-3">
        <slot name="actions" />
      </div>
    </div>
  </article>
</template>
