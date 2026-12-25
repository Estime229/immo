<script setup lang="ts">
import type { TaxDeadline } from '~/types/tax'
import { parseAmount, paymentKindOf, taxText } from '~/utils/tax'

/** « C'est fait » : le jour, et ce qui a été payé si la date est celle d'un paiement. */
const props = defineProps<{ deadline: TaxDeadline; year: number }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()
const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const date = ref(today)
const amount = ref('')
const kind = paymentKindOf(props.deadline)

async function save() {
  if (!date.value || date.value > today) {
    error.value = "Indiquez un jour, aujourd'hui au plus tard."
    return
  }
  const paid = kind ? parseAmount(amount.value) : null
  // La date d'abord : la cocher deux fois ne change rien, alors qu'un montant envoyé deux fois compterait double.
  const ok = await submit(async () => {
    await taxApi.markDeadline(props.deadline.code, { year: props.year, done: true, done_on: date.value })
    if (kind && paid !== null) await taxApi.createEntry(props.year, { kind, amount: paid, occurred_on: date.value })
  })
  if (ok) emit('saved', paid !== null ? "C'est noté, avec le montant payé." : "C'est noté.")
}
</script>

<template>
  <CoreFormModal title="C'est fait" save="Confirmer" :busy="busy" :error="error" :dirty="!!amount || date !== today" @close="emit('close')" @save="save">
    <p class="mb-4.5 mt-0 text-[15px] font-bold">{{ taxText(deadline.label.fr) }}</p>
    <div class="flex flex-col gap-4.5">
      <FormsMoneyInput v-if="kind" v-model="amount" label="Montant payé (facultatif)" placeholder="Ex. 32 000" hint="Il sera retiré de ce qui reste à payer. Laissez vide si vous l'avez déjà ajouté." />
      <FormsInput v-model="date" label="Fait le" type="date" :max="today" />
    </div>
  </CoreFormModal>
</template>
