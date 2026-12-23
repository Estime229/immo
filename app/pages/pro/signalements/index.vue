<script setup lang="ts">
import { CircleCheck } from '@lucide/vue'

definePageMeta({ layout: 'pro' })
</script>

<template>
  <SignalsList side="landlord">
    <template #empty>
      <ProEmptyPanel :icon="CircleCheck" title="Aucun signalement" text="Quand un locataire signale un problème depuis son espace, il arrive ici." />
    </template>
  </SignalsList>
</template>
