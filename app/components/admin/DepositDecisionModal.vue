<script setup lang="ts">
import type { Deposit } from '~/types/deposit'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Trancher un désaccord : la part du propriétaire, et l'explication envoyée aux deux. Versement immédiat. */
const props = defineProps<{ deposit: Deposit }>()
const emit = defineEmits<{ close: []; sent: [deposit: Deposit] }>()

const depositsApi = useDepositsApi()
const claimed = props.deposit.claim?.amount ?? 0
const amount = ref('')
const note = ref('')
const busy = ref(false)
const error = ref('')

const retained = computed(() => (amount.value === '' ? null : Number(amount.value)))
const tooMuch = computed(() => (retained.value ?? 0) > claimed)
const ready = computed(() => retained.value !== null && !tooMuch.value && note.value.trim().length >= 10)
const CHOICES = [{ label: 'Tout rendre au locataire', value: '0' }, { label: 'Accorder toute la demande', value: String(Math.round(claimed)) }]

async function send() {
  if (retained.value === null) return
  busy.value = true
  error.value = ''
  try {
    emit('sent', await depositsApi.decide(props.deposit.id, { retained_amount: retained.value, note: note.value.trim() }))
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "La décision n'a pas pu être enregistrée.") : "La décision n'a pas pu être enregistrée."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Décider de la caution" save="Verser et clore" saving="Versement…" width="520px" :busy="busy" :error="error" :disabled="!ready" :dirty="!!amount || !!note.trim()" @close="emit('close')" @save="send">
    <FormsMoneyInput v-model="amount" label="À verser au propriétaire" placeholder="0" :invalid="tooMuch" :hint="`Au plus ${formatFcfa(claimed)}, le montant demandé.`" />
    <div class="mt-2.5 flex flex-wrap gap-2">
      <button v-for="c in CHOICES" :key="c.value" type="button" class="min-h-11 rounded-pill border px-3.5 text-[14px] font-semibold" :class="amount === c.value ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'" :aria-pressed="amount === c.value" @click="amount = c.value">{{ c.label }}</button>
    </div>
    <label class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Explication, envoyée aux deux</span>
      <textarea v-model="note" rows="4" maxlength="1000" placeholder="Ce que montrent les états des lieux et les photos." class="w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
    <div v-if="retained !== null && !tooMuch" class="mt-4">
      <DataMoneyLine label="Au propriétaire" :value="formatFcfa(retained)" />
      <DataMoneyLine label="Au locataire" :value="formatFcfa(deposit.deposit_amount - retained + deposit.unused_rent_amount)" />
    </div>
    <p class="mb-0 mt-3 text-[14px] text-[var(--text-muted)]">L'argent part tout de suite. La décision est définitive.</p>
  </CoreFormModal>
</template>
