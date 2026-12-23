<script setup lang="ts">
import { CalendarClock } from '@lucide/vue'

definePageMeta({ layout: 'locataire' })
</script>

<template>
  <VisitsList side="tenant">
    <template #empty>
      <FeedbackEmptyState :icon="CalendarClock" title="Aucune visite pour l'instant" description="Demandez une visite depuis l'annonce d'un logement : le propriétaire la confirme ici." action-label="Trouver un logement à visiter" to="/recherche" suggest />
    </template>
  </VisitsList>
</template>
