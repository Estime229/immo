<script setup lang="ts">
import { CalendarClock } from '@lucide/vue'

definePageMeta({ layout: 'pro' })
</script>

<template>
  <VisitsList side="landlord">
    <template #empty>
      <FeedbackEmptyState :icon="CalendarClock" title="Aucune visite pour l'instant" description="Les candidats demandent une visite depuis vos annonces publiées. Vous confirmez l'horaire ici." action-label="Voir mes biens" action-tone="secondary" to="/pro/biens" />
    </template>
  </VisitsList>
</template>
