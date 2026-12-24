<script setup lang="ts">
import { verificationLink, type VerificationSpace } from '~/utils/kycStatus'

/**
 * Rappel de vérification dans la barre latérale de chaque espace, visible sur
 * toutes les pages (pas seulement le tableau de bord). Rien si le compte est vérifié.
 */
const props = defineProps<{ space: VerificationSpace }>()
const { stage, refreshSubmitted } = useVerification()
const route = useRoute()
onMounted(refreshSubmitted)
/** L'accueil de chaque espace a déjà la vérification dans « À faire » : pas de doublon. */
const onDashboard = computed(() => ['/locataire', '/pro', '/artisan'].includes(route.path))

const TODO_TEXT: Record<VerificationSpace, string> = {
  locataire: 'Votre identité est demandée pour signer un bail et retirer de l\'argent.',
  pro: 'Vos annonces seront visibles une fois votre identité validée.',
  artisan: 'Votre identité est demandée pour retirer votre argent.'
}
const card = computed(() => {
  switch (stage.value) {
    case 'verified': return null
    case 'review': return { title: 'Vérification en cours', text: 'Documents en cours d\'examen par l\'équipe Ekaaro.', cta: 'Suivre', box: 'border-info-border bg-info-bg', ink: 'text-info-fg-deep' }
    case 'rejected': return { title: 'Vérification refusée', text: 'Des documents ont été refusés : redéposez-les.', cta: 'Reprendre', box: 'border-danger-border bg-danger-bg', ink: 'text-danger-fg' }
    default: return {
      title: 'Compte non vérifié',
      text: TODO_TEXT[props.space],
      cta: 'Vérifier mon compte',
      box: 'border-warn-border bg-warn-bg',
      ink: 'text-warn-fg'
    }
  }
})
</script>

<template>
  <NuxtLink v-if="card && !onDashboard" :to="verificationLink(route.fullPath)" class="mb-1 block rounded-lg border px-3 py-2.5 transition-[filter] hover:brightness-[.98]" :class="card.box">
    <p class="m-0 flex items-center gap-1.5 text-[14px] font-bold" :class="card.ink">
      <CoreLockIcon v-if="stage === 'todo'" :size="12" />{{ card.title }}
    </p>
    <p class="mb-0 mt-1 text-[13px] leading-[1.45] text-[var(--text-secondary)]">{{ card.text }}</p>
    <p class="mb-0 mt-1.5 text-[13px] font-bold" :class="card.ink">{{ card.cta }} →</p>
  </NuxtLink>
</template>
