<script setup lang="ts">
import { verificationGateCopy, verificationLink } from '~/utils/kycStatus'

/**
 * Page entière remplacée par l'explication quand son action exige une identité validée (créer un
 * bail) : on le dit avant, au lieu de laisser remplir un formulaire que l'API refusera.
 * Pour une fenêtre, voir `<LayoutVerificationRequired>`.
 */
const props = defineProps<{ action: string; backLabel: string; backTo: string }>()
const { stage } = useVerification()
const route = useRoute()
const copy = computed(() => verificationGateCopy(stage.value, props.action))
</script>

<template>
  <section class="rounded-card bg-white p-5.5 text-center shadow-soft sm:px-8 sm:py-9" data-testid="verification-panel">
    <span class="mx-auto grid h-[46px] w-[46px] place-items-center rounded-pill" :class="stage === 'rejected' ? 'bg-danger-bg text-danger-fg' : stage === 'review' ? 'bg-info-bg text-info-fg' : 'bg-green-50 text-green-700'">
      <CoreLockIcon :size="20" />
    </span>
    <h2 class="mb-0 mt-4 text-[17px] font-bold">{{ copy.title }}</h2>
    <p class="mx-auto mb-0 mt-2 max-w-[440px] text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ copy.text }}</p>
    <div class="mt-5.5 flex flex-col justify-center gap-2.5 sm:flex-row">
      <NuxtLink :to="verificationLink(route.fullPath)" class="inline-flex items-center justify-center rounded-md bg-[image:var(--action-primary)] px-5 py-3 text-[15px] font-bold text-white shadow-action">{{ copy.cta }}</NuxtLink>
      <NuxtLink :to="backTo" class="inline-flex items-center justify-center rounded-md border border-[var(--border-default)] bg-white px-5 py-3 text-[15px] font-bold text-sand-900">{{ backLabel }}</NuxtLink>
    </div>
  </section>
</template>
