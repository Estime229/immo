<script setup lang="ts">
import { CalendarDays } from '@lucide/vue'

definePageMeta({ layout: 'locataire' })
</script>

<template>
  <BookingList side="tenant">
    <template #empty>
      <FeedbackEmptyState
        :icon="CalendarDays"
        title="Aucun séjour pour l'instant"
        description="Les séjours réservés sur Ekaaro apparaissent ici, avec leur reçu."
        action-label="Trouver un séjour"
        to="/recherche?mode=nuit"
        suggest
      />
    </template>
  </BookingList>
</template>
