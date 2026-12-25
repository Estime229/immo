<script setup lang="ts">
import { ArrowUpRight, Lock, Plus } from '@lucide/vue'
import { leasePhase, TENANT_LEASE_PHASE_LABEL } from '~/utils/leases'
import { tenantDepositLine } from '~/utils/deposit'

definePageMeta({ layout: 'locataire' })

const wallet = useTenantWallet()
const withdrawals = useWithdrawals()
const leasesBlock = useTenantLeases()
const { open: payOpen, openPay } = usePaymentModal()
const history = ref<{ load: () => Promise<void>; failed: boolean } | null>(null)
const withdrawOpen = ref(false)

onMounted(wallet.ensureLoaded)
onMounted(withdrawals.load)
onMounted(leasesBlock.ensureLoaded)
const depositsApi = useDepositsApi()
const settlements = useFetchBlock(() => depositsApi.fetchMine())
onMounted(settlements.load)
onMounted(() => useWalletBadge().markAllSeen())
// Une recharge ou un retrait change l'historique : relu à la fermeture.
watch(payOpen, (v, was) => { if (was && !v) history.value?.load() })
watch(withdrawOpen, (v, was) => { if (was && !v) history.value?.load() })

/**
 * Cautions de tous les baux dont l'entrée est payée (actif, préavis, terminé) — pas seulement celle
 * du bail sélectionné. Bail terminé : où en est la restitution ; une fois versée, la caution
 * n'est plus gardée et sort de la liste (elle est dans l'historique).
 */
const deposits = computed(() => leasesBlock.leases.value
  .filter(l => ['active', 'notice', 'terminated'].includes(leasePhase(l)) && Number(l.deposit_amount) > 0)
  .map(l => ({ l, d: settlements.items.value.find(s => s.lease_id === l.id && s.viewer_role === 'tenant') }))
  .filter(({ d }) => d?.status !== 'settled')
  .map(({ l, d }) => ({
    id: l.id,
    place: [l.unit?.name, l.property?.name].filter(Boolean).join(' — ') || 'Logement',
    amount: d?.deposit_amount ?? Number(l.deposit_amount),
    phase: d ? tenantDepositLine(d) : TENANT_LEASE_PHASE_LABEL[leasePhase(l)]
  })))
/** Les deux listes sont nécessaires : sinon une caution déjà rendue s'afficherait comme gardée. */
const depositsState = computed(() => [leasesBlock.state.value, settlements.state.value].includes('error') ? 'error' : [leasesBlock.state.value, settlements.state.value].some(s => s === 'loading' || s === 'idle') ? 'loading' : 'ready')
const depositsTotal = computed(() => deposits.value.reduce((sum, d) => sum + d.amount, 0))

/* Solde, historique, cautions et retraits : un seul bandeau d'erreur pour la page (audit D7). */
const somethingFailed = computed(() => wallet.state.value === 'error' || withdrawals.state.value === 'error' || depositsState.value === 'error' || !!history.value?.failed)
function retryAll() {
  if (wallet.state.value === 'error') wallet.reload()
  if (withdrawals.state.value === 'error') withdrawals.load()
  if (leasesBlock.state.value === 'error') leasesBlock.reload()
  if (settlements.state.value === 'error') settlements.load()
  if (history.value?.failed) history.value.load()
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <FeedbackPartialError v-if="somethingFailed" class="mb-4.5" @retry="retryAll" />
    <DataSkeletonCard v-if="wallet.state.value === 'loading' || wallet.state.value === 'idle'" :height="170" :lines="0" />

    <p v-else-if="wallet.state.value === 'error'" class="m-0 rounded-card bg-white shadow-soft p-5.5 text-[15px] text-[var(--text-muted)]">Solde indisponible pour le moment.</p>

    <!-- Un seul solde en aplat (pas de dégradé décoratif) ; boutons à droite dès que la largeur le permet. -->
    <section v-else class="flex flex-col gap-4.5 rounded-card bg-[var(--surface-inverse)] p-6 text-white sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:p-6">
      <div class="min-w-0">
        <p class="m-0 text-[13px] font-bold uppercase tracking-label text-white/[.62]">Solde</p>
        <p class="mb-0 mt-2.5 font-mono text-[34px] font-bold leading-none tracking-[-.02em]">{{ formatFcfaShort(wallet.balanceTotal.value) }}</p>
        <p v-if="withdrawals.pending.value" class="mb-0 mt-1.5 text-[14px] font-semibold text-white/90">
          <span class="font-mono">{{ formatFcfa(Number(withdrawals.pending.value.amount)) }}</span> en cours de retrait, déjà déduits de ce solde.
        </p>
        <!-- La seule phrase d'aide de la page : à quoi sert le solde. -->
        <p class="mb-0 mt-2.5 max-w-[520px] text-[14px] leading-[1.5] text-white/[.66]">Il paie vos loyers et vos séjours. Vous pouvez aussi le retirer vers Mobile Money.</p>
      </div>
      <div class="flex flex-none flex-wrap gap-2.5">
        <button type="button" class="inline-flex items-center gap-1.5 rounded-pill bg-white px-5 py-3 text-[15px] font-bold text-green-900" @click="openPay('recharge')"><Plus class="h-4 w-4" :stroke-width="2.2" />Recharger</button>
        <button type="button" class="inline-flex items-center gap-1.5 rounded-pill border border-white/40 px-5 py-3 text-[15px] font-bold text-white" @click="withdrawOpen = true"><ArrowUpRight class="h-4 w-4" :stroke-width="1.9" />Retirer</button>
      </div>
    </section>

    <WalletInconsistencyNote />

    <div class="mt-4.5 grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <WalletTransactionHistory ref="history" class="min-w-0" quiet-error />

      <div class="flex flex-col gap-4.5">
        <section class="rounded-card bg-white shadow-soft p-5.5">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="m-0 text-[16px] font-bold">Cautions gardées par Ekaaro</h2>
            <span v-if="deposits.length > 1" class="font-mono text-[14px] font-bold text-clay-700">{{ formatFcfaShort(depositsTotal) }}</span>
          </div>
          <p class="mb-2 mt-1 text-[13px] text-[var(--text-faint)]">Elles restent hors de votre solde et vous sont rendues après l'état des lieux de sortie.</p>
          <DataSkeletonCard v-if="depositsState === 'loading'" :height="46" :lines="0" />
          <p v-else-if="depositsState === 'error'" class="m-0 py-2 text-[15px] text-[var(--text-muted)]">Pas disponible pour le moment.</p>
          <p v-else-if="!deposits.length" class="m-0 py-3 text-[14px] text-[var(--text-muted)]">Aucune caution gardée par Ekaaro pour l'instant : elle apparaît ici dès que la caution et l'avance d'un bail sont payées.</p>
          <NuxtLink v-for="d in deposits" :key="d.id" :to="`/locataire/bail?lease=${d.id}`" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0">
            <div class="grid h-9 w-9 flex-none place-items-center rounded-md bg-[var(--surface-escrow)] text-clay-700"><Lock class="h-4 w-4" :stroke-width="1.9" /></div>
            <div class="min-w-0 flex-1">
              <p class="m-0 truncate text-[15px] font-bold">{{ d.place }}</p>
              <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ d.phase }}</p>
            </div>
            <span class="font-mono text-[15px] font-bold text-clay-700">{{ formatFcfaShort(d.amount) }}</span>
          </NuxtLink>
        </section>

        <WalletWithdrawalList quiet-error />
      </div>
    </div>

    <WalletWithdrawModal :open="withdrawOpen" @close="withdrawOpen = false" />
  </div>
</template>
