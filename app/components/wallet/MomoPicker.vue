<script setup lang="ts">
import type { PaymentGateway } from '~/types/wallet'

/** Choix du moyen de paiement et du numéro à débiter — partagé par le loyer, le séjour, la caution et la recharge. */
defineProps<{
  gateways: PaymentGateway[]
  state: 'idle' | 'loading' | 'error' | 'ready'
  needsPhone: boolean
}>()
const gatewayId = defineModel<string>('gatewayId', { required: true })
const phone = defineModel<string>('phone', { required: true })
const emit = defineEmits<{ reload: [] }>()
</script>

<template>
  <div>
    <p class="mb-2 mt-0 text-[14px] font-bold">Payer avec</p>
    <DataSkeletonCard v-if="state === 'loading' || state === 'idle'" :height="52" :lines="0" />
    <p v-else-if="state === 'error'" class="m-0 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg">
      Les moyens de paiement n'ont pas pu être chargés.
      <button type="button" class="ml-1 font-bold underline" @click="emit('reload')">Réessayer</button>
    </p>
    <p v-else-if="!gateways.length" class="m-0 rounded-md border border-dashed border-[var(--border-default)] px-3.5 py-3 text-[14px] text-[var(--text-muted)]">Aucun moyen de paiement n'est ouvert pour l'instant. Réessayez plus tard.</p>
    <div v-else class="flex flex-col gap-2" role="radiogroup" aria-label="Moyen de paiement">
      <button
        v-for="g in gateways"
        :key="g.id"
        type="button"
        role="radio"
        :aria-checked="gatewayId === g.id"
        class="flex min-h-12 items-center gap-3 rounded-md border-[1.5px] bg-white p-3.5 text-left"
        :class="gatewayId === g.id ? 'border-green-600' : 'border-[var(--border-default)]'"
        @click="gatewayId = g.id"
      >
        <span class="flex-1 text-[16px] font-semibold">{{ g.name }}</span>
        <CoreBadge v-if="g.isTestMode" tone="warn">Test</CoreBadge>
        <span class="grid h-5 w-5 place-items-center rounded-pill border-2" :class="gatewayId === g.id ? 'border-green-600' : 'border-[var(--border-default)]'">
          <span class="h-2.5 w-2.5 rounded-pill" :class="gatewayId === g.id ? 'bg-green-600' : 'bg-transparent'" />
        </span>
      </button>
    </div>
    <label v-if="needsPhone" class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Numéro Mobile Money</span>
      <input v-model="phone" inputmode="tel" autocomplete="tel" placeholder="01 97 00 00 00" class="h-12 w-full rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-[15px] font-mono text-[16px] outline-none">
      <span class="mt-[7px] block text-[14px] text-[var(--text-faint)]">La demande de paiement arrive sur ce téléphone.</span>
    </label>
  </div>
</template>
