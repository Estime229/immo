<script setup lang="ts">
import type { SignalPriority, SignalSummary, UpdateSignalPayload } from '~/types/tenant'
import { SIGNAL_PRIORITY_LABEL } from '~/utils/signals'

/**
 * Petites modifications d'un signalement par le propriétaire, une fenêtre pour chacune : marquer
 * résolu (note facultative), clore sans suite (motif obligatoire), priorité, intervenant.
 */
export type SignalActionKind = 'resolve' | 'dismiss' | 'priority' | 'assign'
const props = defineProps<{ kind: SignalActionKind; signal: SignalSummary; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; submit: [payload: UpdateSignalPayload] }>()

const CLOSE_REASONS = ['Problème déjà réglé', 'Hors de la responsabilité du propriétaire', 'Signalement en double']
const PRIORITIES: SignalPriority[] = ['urgent', 'high', 'medium', 'low']
const LOOK: Record<SignalActionKind, { title: string; confirm: string }> = {
  resolve: { title: 'Marquer comme résolu', confirm: 'Marquer résolu' },
  dismiss: { title: 'Clore sans suite', confirm: 'Clore sans suite' },
  priority: { title: 'Changer la priorité', confirm: 'Enregistrer' },
  assign: { title: 'Qui intervient ?', confirm: 'Enregistrer' }
}
const initial = props.kind === 'assign' ? props.signal.assigned_to ?? '' : props.kind === 'resolve' ? props.signal.resolution_notes ?? '' : ''
const text = ref(initial)
const priority = ref<SignalPriority>(props.signal.priority)

const dirty = computed(() => text.value.trim() !== initial.trim() || priority.value !== props.signal.priority)
const canSubmit = computed(() => {
  if (props.kind === 'priority') return priority.value !== props.signal.priority
  return props.kind === 'resolve' || !!text.value.trim()
})
function submit() {
  if (!canSubmit.value || props.busy) return
  const t = text.value.trim()
  if (props.kind === 'priority') emit('submit', { priority: priority.value })
  else if (props.kind === 'assign') emit('submit', { assigned_to: t })
  else emit('submit', { status: props.kind === 'resolve' ? 'resolved' : 'closed', ...(t ? { resolution_notes: t } : {}) })
}
const FIELD = 'w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600'
</script>

<template>
  <CoreModal open :title="LOOK[kind].title" width="480px" :dirty="dirty" @close="emit('close')">
    <label v-if="kind === 'resolve'" class="block">
      <span class="mb-[7px] block text-[14px] font-bold">Note pour le locataire (facultative)</span>
      <textarea v-model="text" rows="3" maxlength="1000" placeholder="ex. Joint du robinet remplacé par le plombier." :class="FIELD" />
    </label>

    <template v-else-if="kind === 'dismiss'">
      <p class="mb-3 mt-0 text-[15px] text-[var(--text-muted)]">Le locataire reçoit votre motif. Un signalement clos ne peut pas être rouvert.</p>
      <div class="mb-3 flex flex-wrap gap-2">
        <button v-for="r in CLOSE_REASONS" :key="r" type="button" class="min-h-11 rounded-pill border px-3.5 text-[14px] font-semibold" :class="text === r ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'" :aria-pressed="text === r" @click="text = r">{{ r }}</button>
      </div>
      <textarea v-model="text" rows="3" maxlength="1000" placeholder="Motif (obligatoire)" aria-label="Motif" :class="FIELD" />
    </template>

    <div v-else-if="kind === 'priority'" class="flex flex-col gap-2" role="radiogroup" aria-label="Priorité">
      <label v-for="p in PRIORITIES" :key="p" class="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3.5 text-[15px] font-semibold" :class="priority === p ? 'border-green-600 bg-green-50' : 'border-[var(--border-default)]'">
        <input v-model="priority" type="radio" name="signal-priority" :value="p" class="h-4 w-4 accent-green-600">{{ SIGNAL_PRIORITY_LABEL[p] }}
      </label>
    </div>

    <template v-else>
      <FormsInput v-model="text" label="Nom de l'intervenant" placeholder="ex. Rodrigue Hounsa, plombier" />
      <p class="mb-0 mt-2.5 text-[14px] text-[var(--text-muted)]">Le locataire voit ce nom.</p>
    </template>

    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>

    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">Annuler</CoreButton>
        <CoreButton :tone="kind === 'dismiss' ? 'danger' : 'primary'" :disabled="!canSubmit || busy" @click="submit">{{ busy ? 'Enregistrement…' : LOOK[kind].confirm }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
