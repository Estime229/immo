<script setup lang="ts">
import type { RentalRequestSummary } from '~/types/tenant'
import { frDate } from '~/utils/dates'
import { acceptancePreview, leaseStartIfAccepted } from '~/utils/rentalRequests'

/** Retenir un candidat est définitif : ce qui va se passer, et les montants du bail préparé. */
const props = defineProps<{ request: RentalRequestSummary; name: string; others: number; todayIso: string; busy: boolean; error: string }>()
const emit = defineEmits<{ close: []; confirm: [] }>()
const preview = computed(() => (props.request.unit ? acceptancePreview(props.request.unit) : null))
const start = computed(() => leaseStartIfAccepted(props.request, props.todayIso))
const startLabel = computed(() => frDate(`${start.value.date}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' }))
</script>

<template>
  <CoreModal open :title="`Retenir ${name} ?`" width="500px" @close="emit('close')">
    <ul class="m-0 list-disc space-y-1.5 pl-5 text-[15px] leading-[1.55] text-[var(--text-secondary)]">
      <li>Un bail est préparé : vous le relisez, puis vous l'envoyez pour signature.</li>
      <li>Le logement est bloqué dans votre calendrier à partir du {{ startLabel }}.</li>
      <li v-if="others">{{ others > 1 ? `Les ${others} autres candidats en attente sont refusés et prévenus.` : 'L\'autre candidat en attente est refusé et prévenu.' }}</li>
      <li><strong>C'est définitif.</strong></li>
    </ul>
    <div v-if="preview" class="mt-4 rounded-md border border-[var(--border-default)] bg-white px-4 py-3">
      <DataMoneyLine label="Loyer mensuel" :value="formatFcfa(preview.rent)" />
      <DataMoneyLine :label="`Caution (${preview.depositMonths} mois)`" :value="formatFcfa(preview.deposit)" />
      <DataMoneyLine v-if="preview.advance" :label="`Avance (${preview.advanceMonths} mois)`" :value="formatFcfa(preview.advance)" />
      <DataMoneyLine label="Début du bail" :value="startLabel" total />
    </div>
    <p v-if="start.past" class="mb-0 mt-3 rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-[14px] text-warn-fg-deep">La date souhaitée par le candidat est passée : changez la date de début du bail avant de l'envoyer.</p>
    <p v-if="preview?.prepaidIgnored" class="mb-0 mt-3 text-[14px] text-[var(--text-muted)]">Les loyers payés d'avance prévus sur le logement ne sont pas repris dans ce bail.</p>
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="emit('close')">Annuler</CoreButton>
        <CoreButton :disabled="busy" @click="emit('confirm')">{{ busy ? 'Préparation…' : 'Retenir' }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
