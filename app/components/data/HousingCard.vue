<script setup lang="ts">
import { Home, MapPin } from '@lucide/vue'

/**
 * Carte d'un logement loué ou réservé, sur le tableau de bord (audit Airbnb, D5).
 * Même silhouette que la carte de recherche (SearchPropertyCard) : grande photo,
 * état posé sur la photo, puis trois lignes — logement, lieu, loyer ou dates.
 * Toute la carte est un lien ; le slot `actions` reste hors du lien.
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
  <div class="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-0.5 hover:shadow-card">
    <NuxtLink :to="to" class="block min-w-0 text-inherit no-underline">
      <span class="relative block h-[168px] overflow-hidden bg-sand-200">
        <img v-if="photoState === 'photo'" :src="photoUrl!" alt="" class="h-full w-full object-cover" loading="lazy">
        <Home v-else-if="photoState === 'none'" class="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 text-sand-500" :stroke-width="1.6" aria-hidden="true" />
        <span v-if="photoState === 'photo'" class="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/30 to-transparent" />
        <CoreBadge v-if="badge" :tone="badgeTone ?? 'neutral'" class="absolute bottom-2.5 left-2.5 shadow-[0_1px_4px_rgba(0,0,0,.18)]">{{ badge }}</CoreBadge>
      </span>
      <span class="block p-4 pb-3.5">
        <span class="block truncate text-[15px] font-bold">{{ title }}</span>
        <span v-if="place" class="mt-1 flex items-center gap-1 text-[14px] text-[var(--text-muted)]">
          <MapPin class="h-3.5 w-3.5 flex-none" :stroke-width="1.9" />
          <span class="truncate">{{ place }}</span>
        </span>
        <span class="mt-2.5 block"><slot /></span>
      </span>
    </NuxtLink>
    <div v-if="$slots.actions" class="mt-auto flex flex-wrap items-center gap-2 border-t border-sand-200 px-4 py-3">
      <slot name="actions" />
    </div>
  </div>
</template>
