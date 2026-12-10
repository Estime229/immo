<script setup lang="ts">
import { Check } from '@lucide/vue'

/**
 * Une ligne du profil (audit Airbnb F8) : le libellé, la valeur enregistrée, la raison de la demande,
 * et un seul bouton à droite (« Modifier », « Ajouter », « Voir »…). En édition, le formulaire de la
 * ligne remplace la valeur et le bouton devient « Annuler ». Pendant qu'une ligne est en édition,
 * les autres sont verrouillées (`locked`) : une seule chose à la fois.
 */
const props = withDefaults(defineProps<{
  label: string
  value?: string
  reason?: string
  /** Libellé du bouton ; sans bouton, la ligne est en lecture seule. */
  action?: string
  /** Lien plutôt que bouton (ex. vérification d'identité → /kyc). */
  to?: string
  editing?: boolean
  locked?: boolean
  danger?: boolean
  /** Vient d'être enregistrée : « Enregistré » s'affiche à côté de la valeur. */
  saved?: boolean
}>(), { editing: false, locked: false, danger: false, saved: false })

const emit = defineEmits<{ action: []; cancel: [] }>()

const formEl = ref<HTMLElement | null>(null)
/** Le premier champ du formulaire reçoit le curseur : on peut taper tout de suite. */
watch(() => props.editing, async (on) => {
  if (!on) return
  await nextTick()
  formEl.value?.querySelector<HTMLElement>('input, select, textarea')?.focus()
})

const actionClass = computed(() => [
  'inline-flex min-h-[44px] flex-none items-center rounded-sm px-2 text-[15px] font-bold underline underline-offset-[3px] disabled:cursor-not-allowed disabled:no-underline',
  props.danger ? 'text-danger-fg' : 'text-green-700'
])
</script>

<template>
  <div class="border-b border-sand-200 py-4 last:border-b-0" :class="{ 'opacity-45': locked && !editing }">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1 pt-2">
        <p class="m-0 text-[16px] font-bold" :class="danger ? 'text-danger-fg' : 'text-[var(--text-primary)]'">{{ label }}</p>
        <div v-if="!editing" class="mt-1 text-[15px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          <slot name="value">{{ value }}</slot>
          <span v-if="saved" class="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-[14px] font-bold text-ok-fg" role="status"><Check class="h-3.5 w-3.5" :stroke-width="2.4" />Enregistré</span>
        </div>
        <p v-if="reason" class="mb-0 mt-1 text-[14px] leading-[1.5] text-[var(--text-faint)]">{{ reason }}</p>
      </div>
      <button v-if="editing" type="button" :class="actionClass" @click="emit('cancel')">Annuler</button>
      <template v-else-if="action">
        <NuxtLink v-if="to && !locked" :to="to" :class="actionClass">{{ action }}</NuxtLink>
        <button v-else type="button" :class="actionClass" :disabled="locked" @click="emit('action')">{{ action }}</button>
      </template>
    </div>
    <div v-if="editing" ref="formEl" class="mt-3.5">
      <slot />
    </div>
    <slot name="after" />
  </div>
</template>
