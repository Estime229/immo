<script setup lang="ts">
import type { LeaseInvoice } from '~/types/tenant'
import type { RecoveryRequest } from '~/types/recovery'
import { errorText } from '~/utils/apiErrors'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { frDate } from '~/utils/dates'
import { overdueSummary } from '~/utils/leaseOverdue'

/** Demande d'un dossier de recouvrement : ce qu'il contient, son prix, puis le paiement avec le solde. */
const props = defineProps<{
  leaseId: string
  tenantName: string
  /** Loyers impayés du bail. */
  invoices: LeaseInvoice[]
  fee: number
  /** Un dossier plus ancien existe, pour d'autres loyers. */
  previousDate?: string | null
}>()
const emit = defineEmits<{ close: []; requested: [RecoveryRequest]; recharge: [missing: number] }>()

const recoveryApi = useRecoveryApi()
const wallet = useTenantWallet()
onMounted(() => { if (props.fee) wallet.reload() })

const SHOWN = 4
const due = computed(() => overdueSummary(props.invoices))
const shown = computed(() => (props.invoices.length > SHOWN + 1 ? props.invoices.slice(0, SHOWN) : props.invoices))
const hidden = computed(() => props.invoices.slice(shown.value.length))
const day = (iso: string) => frDate(iso, { day: 'numeric', month: 'long', year: 'numeric' })

/** Solde inconnu : on laisse payer, l'API vérifie. */
const balanceKnown = computed(() => wallet.state.value === 'success')
const missing = computed(() => (props.fee && balanceKnown.value ? Math.max(props.fee - wallet.spendable.value, 0) : 0))

const busy = ref(false)
const error = ref('')
async function confirm() {
  if (missing.value) return emit('recharge', missing.value)
  busy.value = true
  error.value = ''
  try {
    const res = await recoveryApi.request(props.leaseId)
    if (res.charged) wallet.reload()
    emit('requested', res)
  } catch (e) {
    const fallback = "Le dossier n'a pas pu être demandé. Réessayez dans un instant."
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
    if (props.fee) wallet.reload()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreConfirmModal
    title="Dossier de recouvrement"
    :text="`Un PDF à remettre à un huissier : le bail, les loyers impayés et les avis de retard envoyés à ${tenantName}.`"
    :confirm="missing ? 'Recharger mon solde' : fee ? `Payer ${formatFcfa(fee)}` : 'Préparer le dossier'"
    keep="Annuler"
    tone="primary"
    :busy="busy"
    :error="error"
    @close="emit('close')"
    @confirm="confirm"
  >
    <div class="mt-4 rounded-md border border-[var(--border-default)] px-4 py-3">
      <DataMoneyLine v-for="inv in shown" :key="inv.id" :label="day(inv.due_date)" :value="formatFcfa(Number(inv.amount))" />
      <DataMoneyLine v-if="hidden.length" :label="`${hidden.length} autres`" :value="formatFcfa(overdueSummary(hidden).total)" />
      <DataMoneyLine label="Total impayé" :value="formatFcfa(due.total)" total />
    </div>
    <p v-if="previousDate" class="mb-0 mt-3 text-[14px] leading-[1.55] text-[var(--text-muted)]">Votre dossier du {{ day(previousDate) }} ne couvre pas les mêmes loyers.</p>
    <p class="mb-0 mt-3 text-[14px] leading-[1.55] text-[var(--text-muted)]">Il ne remplace ni une mise en demeure ni une décision de justice : remettez-le avec le contrat de bail. Aucun message n'est envoyé à {{ tenantName }}.</p>
    <template v-if="fee">
      <p class="mb-0 mt-3.5 flex items-center justify-between gap-3 border-t border-sand-200 pt-3.5 text-[15px]">
        <span class="text-[var(--text-secondary)]">Votre solde</span>
        <span v-if="balanceKnown" class="font-bold">{{ formatFcfa(wallet.balanceTotal.value) }}</span>
        <span v-else class="text-[var(--text-muted)]">{{ wallet.state.value === 'error' ? 'Vérifié au paiement' : '…' }}</span>
      </p>
      <p v-if="missing" class="mb-0 mt-1.5 text-[14px] font-semibold text-danger-fg">Le dossier coûte {{ formatFcfa(fee) }} : il manque {{ formatFcfa(missing) }}.</p>
      <p v-else class="mb-0 mt-1.5 text-[14px] text-[var(--text-muted)]">Si le PDF ne peut pas être préparé, ces {{ formatFcfa(fee) }} vous sont rendus.</p>
    </template>
  </CoreConfirmModal>
</template>
