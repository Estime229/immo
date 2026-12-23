<script setup lang="ts">
/** Solde négatif (#82) : rien ne peut être payé ni retiré avant une recharge, on le dit clairement (Lot 55). */
defineProps<{ compact?: boolean }>()
const wallet = useTenantWallet()
</script>

<template>
  <div v-if="wallet.state.value === 'success' && wallet.balanceTotal.value < 0" class="rounded-md border border-warn-border bg-warn-bg px-3.5 py-3 text-[14px] leading-[1.55] text-warn-fg" :class="compact ? 'mt-2.5' : 'mt-4.5'">
    <strong>Votre solde est négatif ({{ formatFcfa(wallet.balanceTotal.value) }}).</strong>
    Un paiement a été accepté au-delà de votre solde réel : aucun paiement ni retrait n'est possible avant une recharge.<template v-if="!compact"> Si vous ne vous l'expliquez pas, contactez le support Ekaaro.</template>
  </div>
</template>
