<script setup lang="ts">
import { FileText } from '@lucide/vue'

definePageMeta({ layout: 'pro' })
</script>

<template>
  <CandidatureList side="landlord">
    <template #empty>
      <FeedbackEmptyState :icon="FileText" title="Aucune candidature pour l'instant" description="Les locataires candidatent depuis l'annonce d'un logement en location. En retenant un candidat, vous obtenez un bail prêt à relire et à envoyer." action-label="Voir mes biens" action-tone="secondary" to="/pro/biens" />
    </template>
  </CandidatureList>
</template>
