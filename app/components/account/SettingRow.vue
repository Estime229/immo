<script setup lang="ts">
import { Check } from '@lucide/vue'

/**
 * Une ligne du profil (audit Airbnb F8) : le libellé, la valeur enregistrée, la raison de la demande,
 * et un seul bouton à droite (« Modifier », « Ajouter », « Voir »…). Le bouton ouvre une fenêtre :
 * rien ne se modifie dans la page. Sans bouton, la ligne se lit seulement.
 */
withDefaults(defineProps<{
  label: string
  value?: string
  reason?: string
  action?: string
  /** Lien plutôt que bouton (ex. vérification d'identité → /kyc). */
  to?: string
  danger?: boolean
  /** Vient d'être enregistrée : « Enregistré » s'affiche à côté de la valeur. */
  saved?: boolean
}>(), { danger: false, saved: false })
defineEmits<{ action: [] }>()

const ACTION = 'inline-flex min-h-[44px] flex-none items-center rounded-sm px-2 text-[15px] font-bold underline underline-offset-[3px]'
</script>

<template>
  <div class="border-b border-sand-200 py-3.5 last:border-b-0">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1 pt-2">
        <p class="m-0 text-[16px] font-bold" :class="danger ? 'text-danger-fg' : 'text-[var(--text-primary)]'">{{ label }}</p>
        <div v-if="value || $slots.value" class="mt-1 text-[15px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          <slot name="value">{{ value }}</slot>
          <span v-if="saved" class="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-[14px] font-bold text-ok-fg" role="status"><Check class="h-3.5 w-3.5" :stroke-width="2.4" />Enregistré</span>
        </div>
        <p v-if="reason" class="mb-0 mt-1 text-[14px] leading-[1.5] text-[var(--text-faint)]">{{ reason }}</p>
      </div>
      <NuxtLink v-if="action && to" :to="to" :class="[ACTION, 'text-green-700']">{{ action }}</NuxtLink>
      <button v-else-if="action" type="button" :class="[ACTION, danger ? 'text-danger-fg' : 'text-green-700']" @click="$emit('action')">{{ action }}</button>
    </div>
  </div>
</template>
