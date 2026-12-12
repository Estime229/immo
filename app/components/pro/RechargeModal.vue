<script setup lang="ts">
/**
 * Monté dans le layout pro. Ouverte depuis le paiement d'une intervention, elle propose le montant
 * manquant et y ramène une fois la recharge confirmée ; sinon, recharge libre depuis le portefeuille.
 */
const modal = useProModal()
const targetId = useProModalTarget()
const context = useProRechargeContext()

function onClose(recharged: boolean) {
  const fromIntervention = !!context.value
  context.value = null
  if (fromIntervention && recharged && targetId.value) {
    modal.value = 'payerIntervention'
    return
  }
  if (fromIntervention) targetId.value = null
  modal.value = ''
}
</script>

<template>
  <WalletRechargeModal
    :open="modal === 'recharge'"
    :initial-amount="context?.missing"
    :done-label="context ? 'Reprendre le paiement' : undefined"
    purpose="Crédité sur votre portefeuille dès la confirmation : il sert à payer vos interventions d'artisans."
    @close="onClose"
  />
</template>
