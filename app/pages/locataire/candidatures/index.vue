<script setup lang="ts">
import { FileText } from '@lucide/vue'

definePageMeta({ layout: 'locataire' })
</script>

<template>
  <CandidatureList side="tenant">
    <template #empty>
      <FeedbackEmptyState :icon="FileText" title="Aucune candidature pour l'instant" description="Un logement vous plaît ? Envoyez votre candidature depuis son annonce : la réponse du propriétaire arrive ici." action-label="Trouver un logement" to="/recherche" suggest />
    </template>
  </CandidatureList>
</template>
