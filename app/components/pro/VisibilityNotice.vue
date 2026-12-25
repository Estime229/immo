<script setup lang="ts">
import { REVIEW_DELAY, verificationLink } from '~/utils/kycStatus'

/**
 * Propriétaire pas encore vérifié : il prépare ses biens, mais l'API les cache aux locataires
 * jusqu'à la validation (décision du 21/12/2026). Une phrase, et ce qu'il reste à faire.
 */
const { stage, canAct } = useVerification()
const route = useRoute()
const COPY = {
  todo: { tone: 'warn', text: 'Vos annonces seront visibles une fois votre identité validée.', cta: 'Vérifier mon identité' },
  review: { tone: 'info', text: `Votre pièce est en cours d'examen, réponse ${REVIEW_DELAY}. Vos annonces seront visibles dès la validation.`, cta: '' },
  rejected: { tone: 'danger', text: 'Votre pièce a été refusée : vos annonces restent invisibles des locataires.', cta: 'Envoyer une nouvelle photo' }
} as const
const copy = computed(() => (stage.value === 'verified' ? null : COPY[stage.value]))
</script>

<template>
  <FeedbackAlertBanner v-if="!canAct && copy" :tone="copy.tone" :action-label="copy.cta || undefined" @action="navigateTo(verificationLink(route.fullPath))">{{ copy.text }}</FeedbackAlertBanner>
</template>
