<script setup lang="ts">
import type { AuthResult } from '~/utils/sessionOutcome'
import { roleHomePath } from '~/utils/roleRoutes'

/**
 * Fenêtre de connexion, montée une fois dans app.vue et ouverte par `useAuthModal().openAuth()`.
 * Même parcours que la page /connexion (`AuthFlow`) ; le titre de l'étape passe dans l'en-tête.
 * À partir de la tablette, la page est reprise en miniature : le panneau photo à gauche.
 */
const { options, isOpen, closeAuth, takeSuccess } = useAuthModal()
const favorites = usePropertyFavorites()

const heading = ref('Entrer sur Ekaaro')
const step = ref('email')

watch(isOpen, open => {
  if (!open) return
  heading.value = 'Entrer sur Ekaaro'
  step.value = 'email'
})

function onState(state: { step: string; heading: string }) {
  step.value = state.step
  heading.value = state.heading
}

async function finish(result: AuthResult) {
  // Les cœurs des annonces s'allument tout de suite (les favoris d'un visiteur ne sont pas chargés).
  await favorites.ensureLoaded()
  const next = takeSuccess()
  closeAuth()
  try {
    if (next) await next(result)
    else if (result.kind === 'created' && result.role !== 'tenant') await navigateTo(roleHomePath(result.role))
  } catch {
    // L'action reprise affiche elle-même ses erreurs ; la connexion, elle, a réussi.
  }
}

/** Code demandé, compte en cours de création : un clic à côté ne fait pas tout recommencer. */
const dirty = computed(() => step.value !== 'email')
</script>

<template>
  <CoreModal :open="isOpen" :title="heading" width="460px" aside-width="880px" :dirty="dirty" @close="closeAuth">
    <template #aside>
      <AuthHeroPanel compact />
    </template>
    <AuthFlow
      compact
      :finish="finish"
      :reason="options?.reason"
      :initial-role="options?.initialRole ?? 'locataire'"
      @state="onState"
    />
  </CoreModal>
</template>
