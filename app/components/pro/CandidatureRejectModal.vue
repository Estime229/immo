<script setup lang="ts">
/**
 * Refuser une candidature. S'il y a une conversation, le motif est obligatoire : il part comme
 * message au candidat. `sent` : ce message est déjà parti, il ne reste qu'à enregistrer le refus.
 */
const props = defineProps<{ name: string; firstName?: string | null; unitName?: string; hasConversation: boolean; sent: boolean; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; confirm: [message: string] }>()

const REASONS = [
  'Le logement a été attribué à un autre candidat.',
  'La date d\'emménagement souhaitée ne correspond pas.',
  'Le logement n\'est plus proposé à la location.'
]
const reason = ref('')
const message = ref('')
function pick(r: string) {
  reason.value = r
  message.value = `${props.firstName ? `Bonjour ${props.firstName},` : 'Bonjour,'} merci pour votre candidature pour ${props.unitName ?? 'ce logement'}. ${r} Je ne peux malheureusement pas y donner suite.`
}
const needsMessage = computed(() => props.hasConversation && !props.sent)
</script>

<template>
  <CoreModal open :title="`Refuser la candidature de ${name} ?`" width="500px" :dirty="!!message.trim()" @close="emit('close')">
    <p v-if="sent" class="m-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">Votre message est déjà parti. Il reste à enregistrer le refus.</p>
    <template v-else-if="hasConversation">
      <p class="m-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">Choisissez un motif : le message ci-dessous est envoyé au candidat, puis votre conversation est archivée.</p>
      <div class="mt-3.5 flex flex-col gap-2">
        <button v-for="r in REASONS" :key="r" type="button" class="min-h-11 rounded-md border px-3.5 py-2 text-left text-[15px] font-semibold" :class="reason === r ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'" :aria-pressed="reason === r" @click="pick(r)">{{ r }}</button>
      </div>
      <label class="mt-4 block">
        <span class="mb-[7px] block text-[14px] font-bold">Message au candidat</span>
        <textarea v-model="message" rows="4" maxlength="1000" placeholder="Choisissez un motif, ou écrivez le vôtre." class="w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
      </label>
    </template>
    <p v-else class="m-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">Aucune conversation n'est ouverte avec ce candidat : aucun motif ne peut lui être envoyé.</p>
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">Garder</CoreButton>
        <CoreButton tone="danger" :disabled="busy || (needsMessage && !message.trim())" @click="emit('confirm', message.trim())">{{ busy ? 'Envoi…' : needsMessage ? 'Envoyer et refuser' : 'Refuser' }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
