<script setup lang="ts">
import { ArrowDownToLine, Plus } from '@lucide/vue'

definePageMeta({ layout: 'pro' })

const wallet = useTenantWallet()
const withdrawals = useWithdrawals()
const modal = useProModal()
const history = ref<{ load: () => Promise<void>; failed: boolean } | null>(null)
onMounted(wallet.ensureLoaded)
onMounted(() => useWalletBadge().markAllSeen())
// Un retrait ou une recharge change l'historique : relu à la fermeture.
watch(modal, (v, prev) => { if ((prev === 'retrait' || prev === 'recharge') && v === '') history.value?.load() })
function openRecharge() {
  useProRechargeContext().value = null
  modal.value = 'recharge'
}

/* Solde, retraits et historique : un seul bandeau d'erreur pour la page (audit D7). */
const somethingFailed = computed(() => wallet.state.value === 'error' || withdrawals.state.value === 'error' || !!history.value?.failed)
function retryAll() {
  if (wallet.state.value === 'error') wallet.reload()
  if (withdrawals.state.value === 'error') withdrawals.load()
  if (history.value?.failed) history.value.load()
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <FeedbackPartialError v-if="somethingFailed" class="mb-4.5" @retry="retryAll" />
    <div v-if="wallet.state.value === 'loading'" class="grid grid-cols-1 gap-4.5 sm:grid-cols-2">
      <DataSkeletonCard :height="160" :lines="1" />
      <DataSkeletonCard :height="160" :lines="1" />
    </div>

    <p v-else-if="wallet.state.value === 'error'" class="m-0 rounded-card bg-white shadow-soft p-5.5 text-[15px] text-[var(--text-muted)]">Solde indisponible pour le moment.</p>

    <div v-else>
      <!-- Aplat vert foncé (charte : pas de dégradé décoratif) ; le contraste du texte blanc ne change pas. -->
      <section class="rounded-card bg-[var(--surface-inverse)] p-6 text-white">
        <p class="m-0 text-[13px] font-bold uppercase tracking-label text-white/[.62]">Solde</p>
        <p class="mb-0 mt-3 font-mono text-[34px] font-bold tracking-[-.02em]">{{ formatFcfa(wallet.balanceTotal.value) }}</p>
        <p class="mb-0 mt-2.5 text-[15px] leading-[1.55] text-white/75">Alimenté par vos loyers et séjours encaissés. Retirable vers Mobile Money (MTN ou Moov), rechargeable pour payer vos interventions d'artisans.</p>
        <p v-if="withdrawals.pending.value" class="mb-0 mt-1.5 text-[14px] font-semibold text-white/90"><span class="font-mono">{{ formatFcfa(Number(withdrawals.pending.value.amount)) }}</span> en cours de retrait, déjà déduits de ce solde.</p>
        <div class="mt-4.5 flex flex-wrap gap-2.5">
          <button type="button" class="inline-flex items-center gap-1.5 rounded-pill bg-white px-5 py-3 text-[15px] font-bold text-green-900" @click="modal = 'retrait'">
            <ArrowDownToLine class="h-4 w-4" :stroke-width="1.9" />Retirer
          </button>
          <button type="button" class="inline-flex items-center gap-1.5 rounded-pill bg-white/10 px-5 py-3 text-[15px] font-bold text-white ring-1 ring-white/25 hover:bg-white/[.16]" @click="openRecharge">
            <Plus class="h-4 w-4" :stroke-width="2.2" />Recharger
          </button>
        </div>
      </section>
    </div>

    <WalletInconsistencyNote />
    <WalletWithdrawalList class="mt-4.5" quiet-error />
    <WalletTransactionHistory ref="history" class="mt-4.5" quiet-error />
  </div>
</template>
