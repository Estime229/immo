<script setup lang="ts">
import { CircleCheck } from '@lucide/vue'
import type { AuthResult } from '~/utils/sessionOutcome'
import { roleHomePath } from '~/utils/roleRoutes'
import { verificationGateCopy, verificationLink } from '~/utils/kycStatus'

/**
 * Fenêtre de connexion, montée une fois dans app.vue et ouverte par `useAuthModal().openAuth()`.
 * Même parcours que la page /connexion (`AuthFlow`) ; le titre de l'étape passe dans l'en-tête.
 * À partir de la tablette, la page est reprise en miniature : le panneau photo à gauche.
 * Un compte tout juste créé pour une action réservée aux comptes vérifiés voit une dernière étape
 * « Compte créé » qui mène à la vérification, au lieu d'une deuxième fenêtre par-dessus.
 */
const { options, isOpen, closeAuth, takeSuccess } = useAuthModal()
const favorites = usePropertyFavorites()

const heading = ref('Entrer sur Ekaaro')
const step = ref('email')
/** Compte créé pour une action à vérification : dernière étape de la fenêtre. */
const createdFor = ref<{ action: string; redirect: string } | null>(null)

watch(isOpen, open => {
  if (!open) return
  createdFor.value = null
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
  const verifyFor = options.value?.verifyFor
  const next = takeSuccess()
  if (result.kind === 'created' && verifyFor) {
    createdFor.value = verifyFor
    return
  }
  closeAuth()
  try {
    if (next) await next(result)
    else if (result.kind === 'created' && result.role !== 'tenant') await navigateTo(roleHomePath(result.role))
  } catch {
    // L'action reprise affiche elle-même ses erreurs ; la connexion, elle, a réussi.
  }
}

const createdCopy = computed(() => (createdFor.value ? verificationGateCopy('todo', createdFor.value.action) : null))
const title = computed(() => (createdFor.value ? 'Compte créé' : heading.value))
/** Code demandé, compte en cours de création : un clic à côté ne fait pas tout recommencer. */
const dirty = computed(() => !createdFor.value && step.value !== 'email')
</script>

<template>
  <CoreModal :open="isOpen" :title="title" width="460px" aside-width="880px" :dirty="dirty" @close="closeAuth">
    <template #aside>
      <AuthHeroPanel compact />
    </template>
    <div v-if="createdFor && createdCopy" class="py-1 text-center">
      <span class="mx-auto grid h-14 w-14 animate-[im-pop_.5s_ease] place-items-center rounded-pill bg-green-50 text-green-700"><CircleCheck class="h-7 w-7" :stroke-width="1.9" /></span>
      <p class="mb-0 mt-4 text-[18px] font-bold">Votre compte est prêt</p>
      <p class="mx-auto mb-0 mt-2 max-w-[360px] text-[15px] leading-[1.55] text-[var(--text-secondary)]">{{ createdCopy.text }}</p>
      <NuxtLink
        :to="verificationLink(createdFor.redirect)"
        class="mt-5.5 block rounded-md bg-[image:var(--action-primary)] px-5 py-3.5 text-[16px] font-bold text-white shadow-action"
        @click="closeAuth"
      >{{ createdCopy.cta }}</NuxtLink>
      <button type="button" class="mt-2.5 w-full rounded-md px-5 py-3 text-[15px] font-bold text-[var(--text-muted)]" @click="closeAuth">Plus tard</button>
    </div>
    <AuthFlow
      v-else
      compact
      :finish="finish"
      :reason="options?.reason"
      :initial-role="options?.initialRole ?? 'locataire'"
      @state="onState"
    />
  </CoreModal>
</template>
