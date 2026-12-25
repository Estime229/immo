<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import type { Component } from 'vue'

/**
 * Page d'un seul élément (visite, candidature, demande) : lien de retour vers la liste, chargement,
 * erreur, élément introuvable, puis le contenu (slot `side` : la colonne de droite, voir DataColumns). `flash` confirme la dernière action.
 */
defineProps<{
  backTo: string
  backLabel: string
  state: 'loading' | 'success' | 'missing' | 'error'
  icon: Component
  /** « cette visite » : complète « Impossible de charger … ». */
  what: string
  missingTitle: string
  missingText: string
  flash?: string
}>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink :to="backTo" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> {{ backLabel }}
    </NuxtLink>
    <DataSkeletonCard v-if="state === 'loading'" :height="240" :lines="1" />
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger {{ what }} pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="$emit('retry')">Réessayer</button>
    </FeedbackAlertBanner>
    <FeedbackEmptyState v-else-if="state === 'missing'" :icon="icon" :title="missingTitle" :description="missingText" action-label="Retour à la liste" action-tone="secondary" :to="backTo" />
    <div v-else class="flex flex-col gap-4.5">
      <p v-if="flash" class="m-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>
      <DataColumns>
        <slot />
        <template #side><slot name="side" /></template>
      </DataColumns>
    </div>
  </div>
</template>
