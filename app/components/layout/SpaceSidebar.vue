<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowLeft, ChevronDown } from '@lucide/vue'
import type { SubTab } from '~/components/layout/SubTabs.vue'
import type { VerificationSpace } from '~/utils/kycStatus'

/**
 * Barre latérale des espaces (locataire, propriétaire, artisan) sur grand écran, sur le modèle du tableau de bord
 * organisateur de Veep : marque, carte d'identité (le compte, ou l'équipe pour laquelle on agit),
 * une entrée par page, avec les rubriques du menu ouvert en sous-menu (sous `lg`, ce sont des onglets en
 * haut de la page), rappel de vérification en pied. Sous `lg`, les
 * layouts gardent leur tiroir « Menu » et la barre d'onglets du bas.
 */
export interface SpaceSidebarItem {
  key: string
  label: string
  to: string
  icon: Component
  badge?: string
  active: boolean
  /** Rubriques du menu ; absent ou vide pour une page seule. */
  children?: SubTab[]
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
  <aside class="fixed inset-y-0 left-0 z-30 w-[264px] border-r border-[var(--border-subtle)] bg-white">
    <div class="flex h-full flex-col overflow-y-auto px-4 pb-5">
      <NuxtLink to="/" class="flex h-[76px] flex-none items-center gap-2.5 px-1.5">
        <img src="/images/logo.png" alt="Ekaaro" class="h-9 w-9 rounded-[10px]" width="36" height="36">
        <span class="font-display text-[24px] font-extrabold tracking-[-.03em] text-green-900">ekaaro</span>
        <span v-if="brand" class="rounded-pill bg-sand-100 px-2.5 py-1 text-[12px] font-black uppercase tracking-[.06em] text-[var(--text-secondary)]">{{ brand }}</span>
      </NuxtLink>

      <!-- En haut, sous le logo : l'interrupteur `Locataire | Propriétaire` des espaces qui en ont un. -->
      <div v-if="$slots.top" class="mb-3">
        <slot name="top" />
      </div>

      <div class="flex items-center gap-3 rounded-2xl bg-[var(--surface-page)] p-3">
        <CoreAvatar :name="name" :avatar-url="avatarUrl" :size="40" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[15px] font-extrabold text-[var(--text-primary)]">{{ name }}</p>
          <p class="mb-0 mt-0.5 truncate text-[13px] text-[var(--text-muted)]">{{ subtitle }}</p>
        </div>
      </div>

      <nav class="mt-6 flex flex-col gap-1" :aria-label="label">
        <div v-for="item in items" :key="item.key">
          <!-- Un menu à rubriques ouvre la première ; ses rubriques s'affichent dessous tant qu'on y est. -->
          <NuxtLink
            :to="item.to"
            class="flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-bold transition-[background-color] duration-[var(--duration-base)]"
            :class="!item.active ? 'text-[var(--text-secondary)] hover:bg-sand-50' : item.children?.length ? 'text-green-900 hover:bg-sand-50' : 'bg-green-50 text-green-900'"
            :aria-current="item.active && !item.children?.length ? 'page' : undefined"
            :aria-expanded="item.children?.length ? item.active : undefined"
          >
            <component :is="item.icon" class="h-[19px] w-[19px] flex-none" :stroke-width="1.9" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
            <!-- Menu ouvert : les compteurs sont sur ses rubriques. -->
            <span v-if="item.badge && !(item.active && item.children?.length)" class="rounded-pill bg-clay-500 px-[7px] py-0.5 text-[12px] font-black text-white">{{ item.badge }}</span>
            <ChevronDown v-if="item.children?.length" class="h-4 w-4 flex-none text-[var(--text-faint)]" :class="item.active ? '' : '-rotate-90'" :stroke-width="2" aria-hidden="true" />
          </NuxtLink>
          <ul v-if="item.active && item.children?.length" class="m-0 mb-1.5 ml-[21px] mt-0.5 flex list-none flex-col gap-0.5 border-l border-[var(--border-subtle)] p-0 pl-2.5">
            <li v-for="c in item.children" :key="c.key">
              <NuxtLink
                :to="c.to"
                class="flex min-h-10 items-center gap-2 rounded-md px-3 text-[15px] transition-[background-color] duration-[var(--duration-base)]"
                :class="c.active ? 'bg-green-50 font-bold text-green-900' : 'font-semibold text-[var(--text-secondary)] hover:bg-sand-50'"
                :aria-current="c.active ? 'page' : undefined"
              >
                <span class="min-w-0 flex-1 truncate">{{ c.label }}</span>
                <CoreLockIcon v-if="c.locked" :size="11" class="text-[var(--text-faint)]" />
                <span v-if="c.badge" class="rounded-pill bg-clay-500 px-[7px] py-0.5 text-[12px] font-black text-white">{{ c.badge }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>

      <div class="mt-auto flex flex-col gap-3 pt-6">
        <!-- Action propre à l'espace (le locataire y retrouve la recherche de logement). -->
        <slot name="actions" />
        <LayoutVerificationCard :space="space" />
        <NuxtLink to="/" class="inline-flex items-center gap-2 self-start rounded-pill px-2.5 py-1.5 text-[14px] font-bold text-[var(--text-muted)] transition-colors hover:bg-sand-50 hover:text-[var(--text-primary)]">
          <ArrowLeft class="h-4 w-4" :stroke-width="2" aria-hidden="true" />
          Retour au site
        </NuxtLink>
      </div>
    </div>
  </aside>
</template>
