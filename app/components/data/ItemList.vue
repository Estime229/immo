<script setup lang="ts" generic="T extends string">
import type { Component } from 'vue'
import type { FetchState } from '~/utils/fetchState'

/**
 * Liste en lignes sous deux ou trois onglets : chargement, erreur, liste vide (slot `empty`), onglet
 * vide, puis les lignes (`DataListRow` dans le slot par défaut). Slot `action` : à droite des onglets.
 */
const props = defineProps<{
  state: FetchState
  /** « vos visites » : complète « Impossible de charger … ». */
  what: string
  tabs: { value: T; label: string; count?: number; empty: string }[]
  tab: T
  hasRows: boolean
  icon: Component
}>()
defineEmits<{ 'update:tab': [value: T]; retry: [] }>()
const options = computed(() => props.tabs.map(t => ({ value: t.value, label: t.count === undefined ? t.label : `${t.label} (${t.count})` })))
const ready = computed(() => props.state === 'success')
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="ready || $slots.action" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
      <FormsSegmentedControl v-if="ready" :model-value="tab" :options="options" size="sm" class="max-sm:[&>button]:px-3" @update:model-value="v => $emit('update:tab', v as T)" />
      <slot name="action" />
    </div>
    <div v-if="state === 'loading' || state === 'idle'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger {{ what }} pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="$emit('retry')">Réessayer</button>
    </FeedbackAlertBanner>
    <slot v-else-if="state === 'empty'" name="empty" />
    <FeedbackEmptyState v-else-if="!hasRows" compact :icon="icon" :description="tabs.find(t => t.value === tab)?.empty" />
    <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5"><slot /></ul>
  </div>
</template>
