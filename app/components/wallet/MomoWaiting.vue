<script setup lang="ts">
import { AlertTriangle, ExternalLink, X } from '@lucide/vue'
import type { CheckoutResult } from '~/types/wallet'
import type { MomoStep } from '~/composables/useMobileMoneyCheckout'

/**
 * Écran d'attente d'un paiement Mobile Money : un seul message à la fois, et la confirmation
 * arrive toute seule (plus de « J'ai terminé le paiement »).
 */
const props = defineProps<{
  step: MomoStep
  result: CheckoutResult | null
  amount: number
  errorMessage?: string
  popupBlocked?: boolean
  checking?: boolean
}>()
const emit = defineEmits<{ 'check-again': [] }>()

const redirectUrl = computed(() => (props.result?.mode === 'redirect' ? props.result.url : null))
</script>

<template>
  <div class="py-1 text-center">
    <!-- Demande envoyée au téléphone (ou préparation du paiement) -->
    <template v-if="step === 'waiting'">
      <div class="mx-auto h-14 w-14 animate-[im-spin_.9s_linear_infinite] rounded-pill border-[3px] border-green-100" style="border-top-color: var(--color-green-600)" />
      <p class="mb-0 mt-4 text-[18px] font-bold">{{ result ? 'Validez sur votre téléphone' : 'Préparation du paiement…' }}</p>
      <p class="mb-0 mt-1.5 font-mono text-[16px] font-bold text-[var(--text-primary)]">{{ formatFcfa(amount) }}</p>
      <p v-if="result?.mode === 'mock'" class="mx-auto mb-0 mt-2.5 max-w-[340px] text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ result.instructions?.fr }}</p>
      <p v-else-if="result" class="mx-auto mb-0 mt-2.5 max-w-[340px] text-[16px] leading-[1.6] text-[var(--text-muted)]">
        Une demande de paiement arrive sur votre téléphone. Tapez votre code secret Mobile Money pour l'accepter.
      </p>
      <p class="mx-auto mb-0 mt-3 max-w-[340px] text-[14px] text-[var(--text-faint)]">Gardez cette fenêtre ouverte : la confirmation est automatique.</p>
    </template>

    <!-- Page de paiement ouverte dans un autre onglet -->
    <template v-else-if="step === 'redirect'">
      <div class="mx-auto grid h-14 w-14 place-items-center rounded-pill bg-info-bg text-info-fg"><ExternalLink class="h-6 w-6" :stroke-width="1.9" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold">Payez dans la page qui s'est ouverte</p>
      <p class="mb-0 mt-1.5 font-mono text-[16px] font-bold text-[var(--text-primary)]">{{ formatFcfa(amount) }}</p>
      <p class="mx-auto mb-0 mt-2.5 max-w-[340px] text-[16px] leading-[1.6] text-[var(--text-muted)]">Revenez ensuite sur cette page : la confirmation est automatique.</p>
      <a
        v-if="redirectUrl"
        :href="redirectUrl"
        target="_blank"
        rel="noopener"
        class="mx-auto mt-3.5 inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-[15px] font-bold"
        :class="popupBlocked ? 'bg-[image:var(--action-primary)] text-white shadow-action' : 'text-green-700 underline'"
      >{{ popupBlocked ? 'Ouvrir la page de paiement' : 'La page ne s\'est pas ouverte ?' }}<ExternalLink class="h-4 w-4" :stroke-width="1.9" /></a>
    </template>

    <!-- Pas de réponse à temps : ne jamais pousser à repayer -->
    <template v-else-if="step === 'timeout'">
      <div class="mx-auto grid h-14 w-14 place-items-center rounded-pill bg-warn-bg text-warn-fg"><AlertTriangle class="h-6 w-6" :stroke-width="1.9" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold">Paiement pas encore confirmé</p>
      <p class="mx-auto mb-0 mt-2.5 max-w-[350px] text-[15px] leading-[1.6] text-[var(--text-muted)]">
        Si l'argent a quitté votre compte Mobile Money, ne payez pas une deuxième fois : il sera pris en compte dès que l'opérateur le confirme.
      </p>
      <CoreButton tone="secondary" class="mt-3.5" :disabled="checking" @click="emit('check-again')">{{ checking ? 'Vérification…' : 'Vérifier à nouveau' }}</CoreButton>
    </template>

    <!-- Refus avant tout débit -->
    <template v-else-if="step === 'error'">
      <div class="mx-auto grid h-14 w-14 place-items-center rounded-pill bg-danger-bg text-danger-fg"><X class="h-7 w-7" :stroke-width="2.2" /></div>
      <p class="mb-0 mt-4 text-[18px] font-bold">Le paiement n'a pas démarré</p>
      <p class="mx-auto mb-0 mt-2.5 max-w-[340px] text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ errorMessage }}</p>
    </template>
  </div>
</template>
