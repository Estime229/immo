<script setup lang="ts">
import type { VerificationStage } from '~/utils/kycStatus'

/**
 * Contenu d'une fenêtre d'action quand l'identité manque (signer un bail, payer un séjour) : la
 * fenêtre s'ouvre quand même, et dit quoi faire au lieu de montrer un formulaire voué à l'échec.
 * Le texte vient de `verificationGateCopy` (utils/kycStatus.ts), comme la fenêtre de blocage ;
 * le bouton d'action reste dans le pied de la fenêtre appelante.
 */
defineProps<{ stage: VerificationStage; title: string; text: string }>()
</script>

<template>
  <div class="flex items-start gap-3.5" data-testid="verification-required">
    <span class="grid h-[46px] w-[46px] flex-none place-items-center rounded-pill" :class="stage === 'rejected' ? 'bg-danger-bg text-danger-fg' : stage === 'review' ? 'bg-info-bg text-info-fg' : 'bg-green-50 text-green-700'">
      <CoreLockIcon :size="20" />
    </span>
    <div>
      <p class="m-0 text-[16px] font-bold">{{ title }}</p>
      <p class="mb-0 mt-1.5 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ text }}</p>
    </div>
  </div>
</template>
