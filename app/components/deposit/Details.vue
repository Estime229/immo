<script setup lang="ts">
import type { Deposit } from '~/types/deposit'
import { depositDay, tenantRefund } from '~/utils/deposit'

/**
 * La caution d'un bail terminé : les montants, la retenue demandée avec ses preuves, la réponse du
 * locataire et la décision d'Ekaaro. La même pour le propriétaire, le locataire et l'équipe.
 */
const props = defineProps<{ deposit: Deposit; side: 'landlord' | 'tenant' | 'admin' }>()
const depositsApi = useDepositsApi()

const settled = computed(() => props.deposit.status === 'settled')
/** Une demande que le propriétaire a abandonnée (caution rendue) n'a plus à être lue. */
const claim = computed(() => (props.deposit.outcome === 'released' ? null : props.deposit.claim))
const forTenant = computed(() => props.side === 'tenant')
</script>

<template>
  <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
    <h2 class="m-0 mb-2.5 text-[18px] font-bold">Caution</h2>
    <DataMoneyLine :label="settled ? 'Payée à l\'entrée' : 'Gardée par Ekaaro'" :value="formatFcfa(deposit.deposit_amount)" />
    <template v-if="settled">
      <DataMoneyLine v-if="deposit.retained_amount" label="Retenue, versée au propriétaire" :value="formatFcfa(deposit.retained_amount)" />
      <DataMoneyLine v-if="deposit.unused_rent_amount" label="Loyers payés d'avance, rendus aussi" :value="formatFcfa(deposit.unused_rent_amount)" />
      <DataMoneyLine :label="forTenant ? 'Versé sur votre solde' : 'Versé au locataire'" :value="formatFcfa(tenantRefund(deposit))" total />
    </template>
    <template v-else>
      <DataMoneyLine v-if="claim" label="Retenue demandée" :value="formatFcfa(claim.amount)" />
      <DataMoneyLine v-if="deposit.unused_rent_amount" label="Loyers payés d'avance, à rendre aussi" :value="formatFcfa(deposit.unused_rent_amount)" />
    </template>

    <div v-if="claim" class="mt-4 border-t border-sand-200 pt-4">
      <h3 class="m-0 text-[15px] font-bold">{{ side === 'landlord' ? 'Votre demande' : 'Demande du propriétaire' }}, le {{ depositDay(claim.claimed_at) }}</h3>
      <p class="mb-0 mt-1 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ claim.reason }}</p>
      <ul v-if="claim.invoices.length" class="m-0 mt-2 list-none p-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
        <li v-for="i in claim.invoices" :key="i.id">Loyer du {{ depositDay(i.due_date) }} : {{ formatFcfa(i.amount) }}</li>
      </ul>
      <div v-if="claim.photo_count" class="mt-3 flex flex-wrap gap-2.5">
        <DataProtectedPhotos :key="deposit.id" :count="claim.photo_count" :url-at="i => depositsApi.photoUrl(deposit.id, i)" />
      </div>
    </div>
    <div v-if="claim?.tenant_response" class="mt-4 border-t border-sand-200 pt-4">
      <h3 class="m-0 text-[15px] font-bold">{{ forTenant ? 'Votre réponse' : 'Réponse du locataire' }}</h3>
      <p class="mb-0 mt-1 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ claim.tenant_response }}</p>
    </div>
    <div v-if="deposit.decision_note" class="mt-4 border-t border-sand-200 pt-4">
      <h3 class="m-0 text-[15px] font-bold">Décision de l'équipe Ekaaro</h3>
      <p class="mb-0 mt-1 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ deposit.decision_note }}</p>
    </div>
  </section>
</template>
