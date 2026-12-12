<script setup lang="ts">
import { ChevronLeft, ChevronRight, Heart, ImageOff, MapPin } from '@lucide/vue'
import type { ListingCard } from '~/utils/propertyListing'
import { listingStatusLabel } from '~/utils/propertyListing'
import { displayName } from '~/utils/displayName'

const props = defineProps<{ listing: ListingCard; favorite: boolean; priceSuffix?: string }>()
const emit = defineEmits<{ open: []; favorite: []; hover: []; unhover: [] }>()

/** Noms saisis en capitales (« AKASSATO », « Résidence DOSSOU ») ramenés en casse lisible — affichage seulement. */
const title = computed(() => displayName(props.listing.title))
const place = computed(() => [props.listing.neighborhoodName, props.listing.cityName].filter(Boolean).map(displayName).join(', '))

/** Libellé français de l'état (jamais le code brut) — vide pour un logement libre. */
const statusLabel = computed(() => listingStatusLabel(props.listing.status))
/** Ligne d'en-tête de la carte (façon date des cartes Veep) : la taille du logement. */
const sizeLine = computed(() => [
  props.listing.bedrooms > 0 ? `${props.listing.bedrooms} chambre${props.listing.bedrooms > 1 ? 's' : ''}` : 'Studio',
  props.listing.surface ? `${props.listing.surface} m²` : ''
].filter(Boolean).join(' · '))
/** Pastille blanche sur la photo : l'offre, déduite de l'unité de prix affichée (« / nuit » ou « / mois »). */
const offerLabel = computed(() => (props.priceSuffix?.includes('nuit') ? 'Séjour' : props.priceSuffix?.includes('mois') ? 'Location' : ''))

const photos = computed(() => (props.listing.photoUrls.length ? props.listing.photoUrls : props.listing.photoUrl ? [props.listing.photoUrl] : []))
const slideCount = computed(() => Math.max(photos.value.length, 1))
const slideWidthPct = computed(() => 100 / slideCount.value)
const activeIndex = ref(0)

function setIndex(i: number) {
  activeIndex.value = (i + slideCount.value) % slideCount.value
}

function onFavoriteClick(e: MouseEvent) {
  e.stopPropagation()
  emit('favorite')
}

let touchStartX = 0
function onTouchStart(e: TouchEvent) {
  touchStartX = e.touches[0]!.clientX
}
function onTouchEnd(e: TouchEvent) {
  const dx = e.changedTouches[0]!.clientX - touchStartX
  if (Math.abs(dx) > 32) setIndex(activeIndex.value + (dx < 0 ? 1 : -1))
}
</script>

<template>
  <!-- Carte façon Veep : blanche, très arrondie, posée sur une ombre douce plutôt que cernée d'une bordure. -->
  <div
    class="group cursor-pointer overflow-hidden rounded-card bg-white shadow-soft transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-1 hover:shadow-lift"
    :class="{ 'opacity-70': listing.virtual }"
    role="link"
    tabindex="0"
    :aria-label="title"
    @click="!listing.virtual && emit('open')"
    @keydown.enter.self="!listing.virtual && emit('open')"
    @mouseenter="emit('hover')"
    @mouseleave="emit('unhover')"
  >
    <div class="relative h-[184px] overflow-hidden bg-sand-200" @touchstart="onTouchStart" @touchend="onTouchEnd">
      <div
        class="flex h-full transition-transform duration-300 ease-out"
        :style="{ width: `${slideCount * 100}%`, transform: `translateX(-${activeIndex * slideWidthPct}%)` }"
      >
        <div
          v-for="(url, i) in (photos.length ? photos : [null])"
          :key="i"
          class="h-full flex-none bg-cover bg-center"
          :style="{ width: `${slideWidthPct}%`, backgroundImage: url ? `url(${url})` : undefined }"
        />
      </div>
      <ImageOff v-if="!photos.length" class="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 text-sand-500" :stroke-width="1.6" aria-hidden="true" />

      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/25 to-transparent" />

      <span v-if="offerLabel" class="absolute left-3 top-3 rounded-pill bg-white px-3 py-1 text-[12.5px] font-bold text-[var(--text-primary)] shadow-[0_1px_4px_rgba(0,0,0,.12)]">{{ offerLabel }}</span>

      <template v-if="photos.length > 1">
        <button
          type="button"
          class="absolute left-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-pill bg-white/[.9] text-sand-900 opacity-0 shadow-[0_1px_4px_rgba(0,0,0,.18)] transition-opacity group-hover:opacity-100"
          aria-label="Photo précédente"
          @click.stop="setIndex(activeIndex - 1)"
        ><ChevronLeft class="h-4 w-4" :stroke-width="2.2" /></button>
        <button
          type="button"
          class="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-pill bg-white/[.9] text-sand-900 opacity-0 shadow-[0_1px_4px_rgba(0,0,0,.18)] transition-opacity group-hover:opacity-100"
          aria-label="Photo suivante"
          @click.stop="setIndex(activeIndex + 1)"
        ><ChevronRight class="h-4 w-4" :stroke-width="2.2" /></button>
        <div class="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
          <button
            v-for="(url, i) in photos"
            :key="i"
            type="button"
            class="h-1.5 rounded-pill transition-[width,background-color]"
            :class="i === activeIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/50'"
            :aria-label="`Photo ${i + 1}`"
            @click.stop="setIndex(i)"
          />
        </div>
      </template>

      <button
        type="button"
        class="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-pill bg-white/[.92] shadow-[0_1px_4px_rgba(0,0,0,.12)]"
        :aria-label="favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
        :aria-pressed="favorite"
        @click="onFavoriteClick"
      >
        <Heart class="h-4 w-4" :class="favorite ? 'fill-current text-fav' : 'text-[var(--text-secondary)]'" :stroke-width="2" />
      </button>
    </div>
    <div class="px-5 pb-[18px] pt-4">
      <p class="m-0 truncate text-[12px] font-extrabold uppercase tracking-[.05em] text-green-700">{{ sizeLine }}</p>
      <p class="mb-0 mt-1.5 truncate font-display text-[17px] font-bold tracking-[-.02em] text-[var(--text-primary)]">{{ title }}</p>
      <p class="mb-0 mt-1 flex items-center gap-1 truncate text-[14px] text-[var(--text-muted)]">
        <MapPin class="h-3.5 w-3.5 flex-none" :stroke-width="1.9" aria-hidden="true" />
        <span class="truncate">{{ place || 'Localisation non précisée' }}</span>
      </p>
      <div class="mt-3.5 flex items-baseline justify-between gap-2">
        <p class="m-0 font-mono text-[16.5px] font-extrabold text-green-800">{{ formatFcfaShort(listing.price) }}<span v-if="priceSuffix" class="font-body text-[13px] font-semibold text-[var(--text-faint)]">&nbsp;{{ priceSuffix }}</span></p>
        <span v-if="statusLabel" class="truncate text-[13px] font-bold text-clay-700">{{ statusLabel }}</span>
      </div>
    </div>
  </div>
</template>
