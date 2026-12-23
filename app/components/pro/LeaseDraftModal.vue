<script setup lang="ts">
import type { LeaseContractType, LeaseSummary, UpdateLeaseDraftPayload } from '~/types/tenant'
import { depositExceedsCap, RENT_SUFFIX, validateLeaseForm } from '~/utils/leases'
import { CONTRACT_TYPE_HELP, CONTRACT_TYPE_HINT, CONTRACT_TYPE_LABEL, CONTRACT_TYPES } from '~/utils/leaseDraft'

/** Modifier les conditions d'un bail encore en brouillon. L'enregistrement est fait par la page (`submit`). */
const props = defineProps<{ lease: LeaseSummary; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; submit: [payload: UpdateLeaseDraftPayload] }>()

const l = props.lease
const form = reactive({
  rent: String(Math.round(Number(l.signed_rent))),
  deposit: String(Math.round(Number(l.deposit_amount))),
  startDate: l.start_date.slice(0, 10),
  endDate: l.end_date?.slice(0, 10) ?? '',
  noticePeriod: String(l.notice_period ?? 3),
  contractType: l.contract_type,
  depositAck: false
})
const initial = JSON.stringify(form)
const dirty = computed(() => JSON.stringify(form) !== initial)
const CONTRACT_OPTIONS = CONTRACT_TYPES.map(c => ({ value: c, label: CONTRACT_TYPE_LABEL[c]! }))
const frequency = l.billing_frequency ?? 'monthly'
const exceeds = computed(() => depositExceedsCap(frequency, Number(form.rent), Number(form.deposit)))

const localError = ref('')
function submit() {
  localError.value = validateLeaseForm({ tenantId: l.tenant.id, unitId: l.unit?.id ?? 'x', rent: form.rent, deposit: form.deposit, startDate: form.startDate, endDate: form.endDate, noticePeriod: form.noticePeriod }) ?? ''
  if (!localError.value && exceeds.value && !form.depositAck) localError.value = 'Confirmez l\'accord des deux parties pour une caution au-delà de 3 mois de loyer.'
  if (localError.value) return
  emit('submit', {
    monthlyRent: Number(form.rent),
    depositAmount: Number(form.deposit),
    startDate: form.startDate,
    endDate: form.endDate || null,
    noticePeriod: Number(form.noticePeriod),
    contractType: form.contractType as LeaseContractType,
    depositAcknowledged: exceeds.value ? true : undefined
  })
}
</script>

<template>
  <CoreModal open title="Modifier le brouillon" width="620px" :dirty="dirty" @close="emit('close')">
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <FormsMoneyInput v-model="form.rent" :label="`Loyer ${RENT_SUFFIX[frequency]}`" />
      <FormsMoneyInput v-model="form.deposit" label="Caution" />
      <FormsInput v-model="form.startDate" label="Début" type="date" />
      <FormsInput v-model="form.endDate" label="Fin (facultatif)" type="date" hint="Vide : durée indéterminée." />
      <FormsInput v-model="form.noticePeriod" label="Préavis du locataire (mois)" type="number" mono hint="Entre 1 et 12 mois." />
      <div>
        <FormsSelect v-model="form.contractType" label="Modèle de contrat" :options="CONTRACT_OPTIONS" class="[&_select]:w-full" />
        <p class="mb-0 mt-[7px] text-[14px] text-[var(--text-faint)]">{{ CONTRACT_TYPE_HINT[form.contractType] ?? '' }}</p>
      </div>
    </div>
    <p class="mb-0 mt-3 text-[14px] leading-[1.55] text-[var(--text-muted)]">{{ CONTRACT_TYPE_HELP }}</p>
    <div v-if="exceeds" class="mt-3.5 rounded-md border border-warn-border bg-warn-bg p-3.5">
      <FormsToggle v-model="form.depositAck" label="Caution au-delà de 3 mois de loyer" hint="Plafond de la Loi 2022-30 : je confirme l'accord des deux parties." />
    </div>
    <template #footer>
      <p v-if="localError || error" class="mb-3 mt-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ localError || error }}</p>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">Annuler</CoreButton>
        <CoreButton :disabled="busy" @click="submit">{{ busy ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
