<script setup lang="ts">
/**
 * Décisions du propriétaire sur un bail, chacune confirmée dans une fenêtre qui dit ce qui va se
 * passer : envoyer, retirer, annuler faute de paiement, résilier (motif obligatoire), supprimer un
 * brouillon. Le slot reçoit ce qui aide à décider (relire le contrat, contacter le support).
 */
export type LeaseActionKind = 'send' | 'withdraw' | 'cancel' | 'terminate' | 'delete'
const props = defineProps<{ kind: LeaseActionKind; tenantName: string; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; confirm: [reason: string] }>()

const LOOK: Record<LeaseActionKind, { title: string; text: string; confirm: string; keep: string }> = {
  send: { title: 'Signer et envoyer', text: `L'envoi vaut votre signature. ${props.tenantName} pourra signer à son tour, et le bail ne sera plus modifiable.`, confirm: 'Signer et envoyer', keep: 'Annuler' },
  withdraw: { title: 'Retirer ce bail', text: `${props.tenantName} ne pourra plus le signer et en sera prévenu. Le logement redevient disponible.`, confirm: 'Retirer le bail', keep: 'Garder' },
  cancel: { title: 'Annuler ce bail', text: 'La caution et l\'avance n\'ont pas été payées dans les 72 heures : le bail est clos et le logement redevient disponible.', confirm: 'Annuler le bail', keep: 'Garder' },
  terminate: { title: 'Résilier ce bail', text: 'Il prend fin aujourd\'hui et le logement redevient disponible. C\'est irréversible.', confirm: 'Résilier', keep: 'Garder' },
  delete: { title: 'Supprimer ce brouillon', text: `Le logement redevient disponible à cette période. ${props.tenantName} n'a rien reçu : le bail n'a jamais été envoyé.`, confirm: 'Supprimer', keep: 'Garder' }
}
const reason = ref('')
const canConfirm = computed(() => props.kind !== 'terminate' || reason.value.trim().length >= 5)
</script>

<template>
  <CoreModal open :title="LOOK[kind].title" width="480px" :dirty="!!reason.trim()" @close="emit('close')">
    <p class="m-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">{{ LOOK[kind].text }}</p>
    <div v-if="$slots.default" class="mt-3"><slot /></div>
    <label v-if="kind === 'terminate'" class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Motif, transmis à {{ tenantName }}</span>
      <textarea v-model="reason" rows="3" maxlength="300" placeholder="5 caractères minimum" class="w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">{{ LOOK[kind].keep }}</CoreButton>
        <CoreButton :tone="kind === 'send' ? 'primary' : 'danger'" :disabled="busy || !canConfirm" @click="emit('confirm', reason.trim())">{{ busy ? 'Un instant…' : LOOK[kind].confirm }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
