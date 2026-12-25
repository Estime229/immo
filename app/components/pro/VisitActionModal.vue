<script setup lang="ts">
import { validateVisitSlot, visitTimeSlots } from '~/utils/visits'

/**
 * Décisions du propriétaire sur une visite : confirmer à un autre horaire, déplacer une visite déjà
 * confirmée, refuser (motif obligatoire, transmis au candidat) ou annuler.
 */
export type VisitActionKind = 'propose' | 'reschedule' | 'reject' | 'cancel'
const props = defineProps<{ kind: VisitActionKind; guest: string; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; submit: [payload: { iso?: string; reason?: string }] }>()

const LOOK: Record<VisitActionKind, { title: string; text: string; confirm: string; danger?: boolean }> = {
  propose: { title: 'Choisir un autre horaire', text: `La visite est confirmée à ce nouvel horaire, et ${props.guest} en est prévenu.`, confirm: 'Confirmer cet horaire' },
  reschedule: { title: 'Changer l\'horaire', text: `${props.guest} est prévenu du nouvel horaire.`, confirm: 'Enregistrer' },
  reject: { title: 'Refuser la visite', text: `${props.guest} est prévenu, avec votre motif.`, confirm: 'Refuser', danger: true },
  cancel: { title: 'Annuler la visite', text: `${props.guest} est prévenu et devra en redemander une.`, confirm: 'Annuler la visite', danger: true }
}
const REASONS = ['Logement déjà loué', 'Créneau indisponible, proposez-en un autre', 'Logement en travaux', 'Logement retiré de la location']
const slots = visitTimeSlots()
const now = new Date()
const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const isSlot = computed(() => props.kind === 'propose' || props.kind === 'reschedule')
const date = ref('')
const time = ref('10:00')
const reason = ref('')
const slotError = ref('')

const canSubmit = computed(() => (isSlot.value ? !!date.value : props.kind === 'cancel' || !!reason.value.trim()))
function submit() {
  if (!isSlot.value) return emit('submit', props.kind === 'reject' ? { reason: reason.value.trim() } : {})
  slotError.value = validateVisitSlot(date.value, time.value) ?? ''
  if (!slotError.value) emit('submit', { iso: new Date(`${date.value}T${time.value}:00`).toISOString() })
}
const FIELD = 'w-full rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] text-[16px] outline-none focus:border-green-600'
</script>

<template>
  <CoreModal open :title="LOOK[kind].title" width="480px" :dirty="!!date || !!reason.trim()" @close="emit('close')">
    <p class="m-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">{{ LOOK[kind].text }}</p>
    <div v-if="isSlot" class="mt-4 grid grid-cols-2 gap-3">
      <label class="block">
        <span class="mb-[7px] block text-[14px] font-bold">Date</span>
        <input v-model="date" type="date" :min="todayIso" class="h-12 px-3" :class="FIELD">
      </label>
      <label class="block">
        <span class="mb-[7px] block text-[14px] font-bold">Heure</span>
        <select v-model="time" class="h-12 px-3" :class="FIELD">
          <option v-for="s in slots" :key="s" :value="s">{{ s.replace(':', ' h ') }}</option>
        </select>
      </label>
    </div>
    <template v-else-if="kind === 'reject'">
      <div class="mb-3 mt-4 flex flex-wrap gap-2">
        <button v-for="r in REASONS" :key="r" type="button" class="min-h-11 rounded-pill border px-3.5 text-left text-[14px] font-semibold" :class="reason === r ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'" :aria-pressed="reason === r" @click="reason = r">{{ r }}</button>
      </div>
      <textarea v-model="reason" rows="2" maxlength="300" placeholder="Motif (obligatoire)" aria-label="Motif du refus" class="resize-none p-3" :class="FIELD" />
    </template>
    <p v-if="slotError || error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ slotError || error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">{{ LOOK[kind].danger ? 'Garder' : 'Annuler' }}</CoreButton>
        <CoreButton :tone="LOOK[kind].danger ? 'danger' : 'primary'" :disabled="busy || !canSubmit" @click="submit">{{ busy ? 'Un instant…' : LOOK[kind].confirm }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
