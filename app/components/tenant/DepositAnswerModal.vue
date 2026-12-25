<script setup lang="ts">
import type { Deposit } from '~/types/deposit'
import { CLAIM_REASON_MIN } from '~/utils/deposit'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Accepter ou refuser la retenue demandée sur sa caution ; un refus s'explique, l'équipe Ekaaro le lit. */
const props = defineProps<{ deposit: Deposit }>()
const emit = defineEmits<{ close: []; sent: [deposit: Deposit] }>()

const depositsApi = useDepositsApi()
const choice = ref<'accept' | 'refuse' | ''>('')
const message = ref('')
const busy = ref(false)
const error = ref('')

const amount = computed(() => props.deposit.claim?.amount ?? 0)
const back = computed(() => props.deposit.deposit_amount - amount.value + props.deposit.unused_rent_amount)
const options = computed(() => [
  { value: 'accept', label: "J'accepte la retenue", hint: back.value > 0 ? `${formatFcfa(back.value)} arrivent tout de suite sur votre solde.` : 'Elle couvre toute la caution.' },
  { value: 'refuse', label: 'Je refuse', hint: "L'équipe Ekaaro compare les états des lieux et les photos, puis décide." }
])
const ready = computed(() => choice.value === 'accept' || (choice.value === 'refuse' && message.value.trim().length >= CLAIM_REASON_MIN))

async function send() {
  busy.value = true
  error.value = ''
  const accept = choice.value === 'accept'
  try {
    emit('sent', await depositsApi.answer(props.deposit.id, accept ? { accept } : { accept, message: message.value.trim() }))
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "Votre réponse n'a pas pu être envoyée.") : "Votre réponse n'a pas pu être envoyée."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Répondre à la demande" save="Envoyer ma réponse" saving="Envoi…" :busy="busy" :error="error" :disabled="!ready" :dirty="!!message.trim()" @close="emit('close')" @save="send">
    <p class="mb-4 mt-0 text-[15px] leading-[1.55] text-[var(--text-secondary)]">Le propriétaire demande {{ formatFcfa(amount) }} sur votre caution de {{ formatFcfa(deposit.deposit_amount) }}. Votre réponse est définitive.</p>
    <div class="flex flex-col gap-2.5" role="radiogroup" aria-label="Votre réponse">
      <label v-for="o in options" :key="o.value" class="flex cursor-pointer items-start gap-3 rounded-md border p-3.5" :class="choice === o.value ? 'border-green-600 bg-green-50' : 'border-[var(--border-default)]'">
        <input v-model="choice" type="radio" name="deposit-answer" :value="o.value" class="mt-0.5 h-5 w-5 flex-none accent-green-600">
        <span class="min-w-0">
          <span class="block text-[15px] font-bold">{{ o.label }}</span>
          <span class="mt-0.5 block text-[14px] leading-[1.5] text-[var(--text-muted)]">{{ o.hint }}</span>
        </span>
      </label>
    </div>
    <label v-if="choice === 'refuse'" class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Pourquoi refusez-vous&nbsp;?</span>
      <textarea v-model="message" rows="4" maxlength="1000" placeholder="ex. La porte était déjà abîmée à mon arrivée." class="w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
  </CoreFormModal>
</template>
