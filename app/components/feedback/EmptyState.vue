<script setup lang="ts">
import { CircleAlert } from '@lucide/vue'
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

/**
 * État vide — le modèle unique des écrans (audit Airbnb, D6) : un pictogramme, un titre,
 * une phrase, un seul bouton. Quand la suite logique est de chercher un logement, `suggest`
 * ajoute la dernière recherche et quelques villes.
 * RÈGLE : une erreur ne doit jamais ressembler à un vide (variant « error »).
 */
interface EmptyStateProps {
  /** Pictogramme lucide, posé dans une grande pastille. */
  icon?: Component
  title?: string
  /** Une phrase : ce qui apparaîtra ici, et comment. Pour une erreur : dire que les données existent toujours. */
  description?: string
  actionLabel?: string
  /** Lien du bouton ; sans lui, le bouton émet `action`. */
  to?: RouteLocationRaw
  /** primary : le bouton plein de l'écran ; secondary : quand la page en a déjà un. */
  actionTone?: 'primary' | 'secondary'
  /** Dernière recherche et villes sous le bouton ; 'cities' : les villes seulement (sur la recherche elle-même). */
  suggest?: boolean | 'cities'
  /** Dans un bloc ou sous des onglets : marges et pastille réduites. */
  compact?: boolean
  /** empty = pointillé neutre ; error = rouge, avec pictogramme */
  variant?: 'empty' | 'error'
}

const props = withDefaults(defineProps<EmptyStateProps>(), { actionTone: 'primary', suggest: false, compact: false, variant: 'empty' })
const emit = defineEmits<{ action: [] }>()

const isError = computed(() => props.variant === 'error')
const hasPicto = computed(() => isError.value || !!props.icon)
const buttonClass = computed(() => [
  'mt-5 inline-flex items-center justify-center rounded-md px-6 font-body text-[15px] font-bold',
  isError.value
    ? 'min-h-12 border-0 bg-danger-fg text-white'
    : props.actionTone === 'primary'
      ? 'min-h-12 bg-[image:var(--action-primary)] text-white shadow-action'
      : 'min-h-11 border border-[var(--border-default)] bg-white text-sand-900 transition-colors hover:border-green-600'
])
</script>

<template>
  <div
    class="flex flex-col items-center rounded-2xl text-center font-body"
    :class="[
      compact ? 'px-4 py-8' : 'px-5 py-12 sm:px-8',
      isError ? 'border border-danger-border bg-danger-bg' : 'border border-dashed border-[var(--border-default)] bg-white'
    ]"
  >
    <div
      v-if="hasPicto"
      class="grid flex-none place-items-center rounded-pill"
      :class="[compact ? 'h-12 w-12' : 'h-16 w-16', isError ? 'bg-danger-tint text-danger-fg' : 'bg-green-50 text-green-700']"
    >
      <CircleAlert v-if="isError" :class="compact ? 'h-5 w-5' : 'h-7 w-7'" :stroke-width="1.8" aria-hidden="true" />
      <component :is="icon" v-else :class="compact ? 'h-5 w-5' : 'h-7 w-7'" :stroke-width="1.7" aria-hidden="true" />
    </div>
    <p
      v-if="title"
      class="mb-0 font-bold leading-snug"
      :class="[compact ? 'text-[16px]' : 'text-[18px]', hasPicto ? 'mt-4' : 'mt-0', isError ? 'text-danger-fg' : 'text-[var(--text-primary)]']"
    >{{ title }}</p>
    <p
      v-if="description"
      class="mx-auto mb-0 max-w-[440px] text-[15px] leading-[1.55]"
      :class="[title ? 'mt-1.5' : hasPicto ? 'mt-3.5' : 'mt-0', isError ? 'text-danger-fg-deep' : 'text-[var(--text-muted)]']"
    >{{ description }}</p>
    <slot />
    <template v-if="actionLabel">
      <NuxtLink v-if="to" :to="to" :class="buttonClass">{{ actionLabel }}</NuxtLink>
      <button v-else type="button" :class="buttonClass" @click="emit('action')">{{ actionLabel }}</button>
    </template>
    <FeedbackSearchSuggestions v-if="suggest && !isError" :last-search="suggest !== 'cities'" />
  </div>
</template>
