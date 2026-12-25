<script setup lang="ts">
import { ChevronRight, HandCoins } from '@lucide/vue'
import { depositDay, depositPersonName, depositPlace } from '~/utils/deposit'

/** Cautions en désaccord, en tête des litiges : les plus anciennes d'abord. Rien à trancher : rien d'affiché. */
const depositsApi = useDepositsApi()
const block = useFetchBlock(async () => (await depositsApi.fetchDisputed()).data)
onMounted(block.load)
</script>

<template>
  <FeedbackAlertBanner v-if="block.state.value === 'error'" tone="danger" class="mb-4.5">
    Impossible de charger les cautions à trancher pour le moment.
    <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
  </FeedbackAlertBanner>
  <section v-else-if="block.items.value.length" class="mb-6" aria-labelledby="deposit-queue">
    <h2 id="deposit-queue" class="m-0 mb-3 text-[16px] font-bold">Cautions à trancher ({{ block.items.value.length }})</h2>
    <div class="divide-y divide-sand-200 rounded-2xl border border-[var(--border-subtle)] bg-white px-5">
      <NuxtLink v-for="d in block.items.value" :key="d.id" :to="`/admin/litiges/caution/${d.lease_id}`" class="flex min-h-16 items-center gap-3.5 py-3 text-inherit no-underline" data-testid="deposit-row">
        <HandCoins class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
        <span class="min-w-0 flex-1">
          <span class="block text-[15px] font-bold [overflow-wrap:anywhere]">{{ formatFcfa(d.claim?.amount ?? 0) }} demandés sur {{ formatFcfa(d.deposit_amount) }}</span>
          <span class="mt-0.5 block text-[13px] text-[var(--text-muted)]">{{ depositPersonName(d.tenant, 'Locataire') }} · {{ depositPlace(d) }}<template v-if="d.claim?.disputed_at"> · en désaccord depuis le {{ depositDay(d.claim.disputed_at) }}</template></span>
        </span>
        <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
      </NuxtLink>
    </div>
  </section>
</template>
