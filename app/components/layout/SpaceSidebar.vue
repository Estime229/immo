<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import type { VerificationSpace } from '~/utils/kycStatus'

/**
 * Barre latérale des espaces (locataire, propriétaire, artisan) sur grand écran, sur le modèle du tableau de bord
 * organisateur de Veep : marque, carte d'identité (le compte, ou l'équipe pour laquelle on agit),
 * une entrée par page avec sa tuile pastel, rappel de vérification en pied. Sous `lg`, les
 * layouts gardent leur tiroir « Menu » et la barre d'onglets du bas.
 */
export interface SpaceSidebarItem {
  key: string
  label: string
  to: string
  icon: Component
  /** Classes de la tuile de l'icône (jetons `tile-*`). */
  tone: string
  badge?: string
  active: boolean
}

defineProps<{
  space: VerificationSpace
  /** Mot accolé à la marque : « Artisan ». Aucun pour le locataire et le propriétaire, que l'interrupteur nomme déjà. */
  brand?: string
  name: string
  subtitle: string
  avatarUrl?: string | null
  items: SpaceSidebarItem[]
  label: string
}>()
</script>

<template>
  <!-- Fixe, et non une colonne de grille : les modales et la barre d'onglets placées à la fin des
  layouts deviendraient sinon des cellules de la grille. Le layout décale son <main> de 264 px. -->
  <aside class="fixed inset-y-0 left-0 z-30 w-[264px] border-r border-[var(--border-subtle)] bg-clay-50">
    <div class="flex h-full flex-col overflow-y-auto px-4 pb-5">
      <NuxtLink to="/" class="flex h-[76px] flex-none items-center gap-2.5 px-1.5">
        <img src="/images/logo.png" alt="Ekaaro" class="h-9 w-9 rounded-[10px]" width="36" height="36">
        <span class="font-display text-[24px] font-extrabold tracking-[-.03em] text-green-900">ekaaro</span>
        <span v-if="brand" class="rounded-pill bg-white px-2.5 py-1 text-[12px] font-black uppercase tracking-[.06em] text-clay-700 shadow-soft">{{ brand }}</span>
      </NuxtLink>

      <!-- En haut, sous le logo : l'interrupteur `Locataire | Propriétaire` des espaces qui en ont un. -->
      <div v-if="$slots.top" class="mb-3">
        <slot name="top" />
      </div>

      <div class="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-soft">
        <CoreAvatar :name="name" :avatar-url="avatarUrl" :size="40" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[15px] font-extrabold text-[var(--text-primary)]">{{ name }}</p>
          <p class="mb-0 mt-0.5 truncate text-[13px] text-[var(--text-muted)]">{{ subtitle }}</p>
        </div>
      </div>

      <nav class="mt-6 flex flex-col gap-1" :aria-label="label">
        <NuxtLink
          v-for="item in items"
          :key="item.key"
          :to="item.to"
          class="flex items-center gap-3 rounded-2xl px-2.5 py-2 text-[15px] font-bold transition-[background-color,box-shadow] duration-[var(--duration-base)]"
          :class="item.active ? 'bg-white text-[var(--text-primary)] shadow-soft' : 'text-[var(--text-secondary)] hover:bg-white/70'"
          :aria-current="item.active ? 'page' : undefined"
        >
          <span class="grid h-9 w-9 flex-none place-items-center rounded-xl" :class="item.tone">
            <component :is="item.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
          <span v-if="item.badge" class="rounded-pill bg-clay-500 px-[7px] py-0.5 text-[12px] font-black text-white">{{ item.badge }}</span>
        </NuxtLink>
      </nav>

      <div class="mt-auto flex flex-col gap-3 pt-6">
        <!-- Action propre à l'espace (le locataire y retrouve la recherche de logement). -->
        <slot name="actions" />
        <LayoutVerificationCard :space="space" />
        <NuxtLink to="/" class="inline-flex items-center gap-2 self-start rounded-pill px-2.5 py-1.5 text-[14px] font-bold text-[var(--text-muted)] transition-colors hover:bg-white/70 hover:text-[var(--text-primary)]">
          <ArrowLeft class="h-4 w-4" :stroke-width="2" aria-hidden="true" />
          Retour au site
        </NuxtLink>
      </div>
    </div>
  </aside>
</template>
