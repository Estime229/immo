<script setup lang="ts">
import type { HousingRequestCriteria } from '~/types/tenant'
import { budgetFit } from '~/utils/housingRequest'

/** Proposer un de ses logements libres à un locataire : le choix, puis un message qui ouvre la conversation. */
const props = defineProps<{
  request: HousingRequestCriteria
  units: { id: string; label: string; price: number }[]
  /** Logements occupés, laissés hors de la liste. */
  occupied: number
  busy: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; submit: [payload: { unitId: string; message: string }] }>()

const unitId = ref(props.units.length === 1 ? props.units[0]!.id : '')
const message = ref('')
function fitLabel(price: number) {
  const fit = budgetFit(price, props.request)
  return fit === 'in' ? 'Dans son budget' : fit === 'above' ? 'Au-dessus de son budget' : fit === 'below' ? 'Sous son budget' : ''
}
</script>

<template>
  <CoreModal open title="Proposer un logement" width="520px" :dirty="!!message.trim()" @close="emit('close')">
    <p class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">Le locataire est prévenu, et une conversation s'ouvre avec lui.</p>
    <div class="flex max-h-[260px] flex-col gap-2 overflow-y-auto" role="radiogroup" aria-label="Logement à proposer">
      <label v-for="u in units" :key="u.id" class="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2" :class="unitId === u.id ? 'border-green-600 bg-green-50' : 'border-[var(--border-default)] bg-white'">
        <input v-model="unitId" type="radio" name="unit" :value="u.id" class="h-4 w-4 flex-none accent-green-600">
        <span class="min-w-0 flex-1">
          <span class="block text-[15px] font-semibold [overflow-wrap:anywhere]">{{ u.label }}</span>
          <span v-if="fitLabel(u.price)" class="block text-[14px]" :class="fitLabel(u.price) === 'Dans son budget' ? 'text-ok-fg' : 'text-[var(--text-muted)]'">{{ fitLabel(u.price) }}</span>
        </span>
        <span class="flex-none text-[15px] font-bold">{{ formatFcfaShort(u.price) }}</span>
      </label>
    </div>
    <p v-if="occupied" class="mb-0 mt-2 text-[14px] text-[var(--text-muted)]">{{ occupied > 1 ? `Vos ${occupied} logements occupés ne sont pas proposés.` : 'Votre logement occupé n\'est pas proposé.' }}</p>
    <label class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Message au locataire (facultatif)</span>
      <textarea v-model="message" rows="3" maxlength="1000" placeholder="Disponibilité, visite possible…" class="w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">Annuler</CoreButton>
        <CoreButton :disabled="busy || !unitId" @click="emit('submit', { unitId, message: message.trim() })">{{ busy ? 'Envoi…' : 'Proposer' }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
