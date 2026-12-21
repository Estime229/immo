<script setup lang="ts">
import { Check } from '@lucide/vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { becomeLandlordDestination, becomeLandlordSteps } from '~/utils/becomeLandlord'

/**
 * Fenêtre « Mettre un bien en location », pour un compte connecté seulement locataire. Elle
 * remplace le passage direct « Passer en espace propriétaire » (page /louer, menu de l'île) et
 * sert aussi au segment « Propriétaire » de l'interrupteur des espaces : on dit d'abord ce qui
 * attend le futur propriétaire (vérification, publication, candidatures), puis on ajoute le rôle
 * et on l'active — même enchaînement qu'avant sur /louer : POST /user/roles (idempotent), puis
 * POST /auth/switch-role. Montée une fois dans app.vue, ouverte par useBecomeLandlord().
 */
const { isOpen, close } = useBecomeLandlord()
const auth = useAuthApi()
const { stage } = useVerification()
const verified = computed(() => stage.value === 'verified')
const steps = computed(() => becomeLandlordSteps(verified.value))

const adding = ref(false)
const error = ref('')
const FALLBACK_ERROR = 'L\'espace propriétaire n\'a pas pu être ouvert. Réessayez.'

async function addLandlordSpace() {
  if (adding.value) return
  adding.value = true
  error.value = ''
  // Destination décidée sur ce que la fenêtre affiche (étape 1 cochée ou non).
  const destination = becomeLandlordDestination(verified.value)
  try {
    await auth.addRole('landlord')
    await auth.switchRole('landlord')
    close()
    await navigateTo(destination)
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, FALLBACK_ERROR) : FALLBACK_ERROR
  } finally {
    adding.value = false
  }
}

function onClose() {
  if (adding.value) return
  error.value = ''
  close()
}

/* Montée dans app.vue : un retour arrière pendant qu'elle est ouverte ne doit pas la laisser à l'écran. */
const route = useRoute()
watch(() => route.fullPath, () => {
  if (isOpen.value && !adding.value) onClose()
})
</script>

<template>
  <CoreModal :open="isOpen" title="Mettre un bien en location" width="480px" @close="onClose">
    <ol class="m-0 list-none p-0">
      <li v-for="(s, i) in steps" :key="s.key" class="relative flex gap-3.5 pb-5 last:pb-1">
        <!-- Fil entre les pastilles : les trois étapes se lisent comme un parcours. -->
        <span v-if="i < steps.length - 1" class="absolute bottom-0 left-[17px] top-10 w-0.5 rounded-pill bg-sand-200" aria-hidden="true" />
        <span
          class="relative grid h-9 w-9 flex-none place-items-center rounded-pill text-[15px] font-black"
          :class="s.done ? 'bg-green-600 text-white' : 'bg-sand-100 text-sand-900'"
        >
          <Check v-if="s.done" class="h-[18px] w-[18px]" :stroke-width="2.6" aria-hidden="true" />
          <template v-else>{{ i + 1 }}</template>
        </span>
        <div class="min-w-0 pt-1">
          <p class="m-0 text-[16px] font-bold text-[var(--text-primary)]">
            {{ s.title }}<span v-if="s.done" class="sr-only"> (étape faite)</span>
          </p>
          <p class="mb-0 mt-1 text-[14.5px] leading-[1.5]" :class="s.done ? 'font-semibold text-green-700' : 'text-[var(--text-muted)]'">{{ s.text }}</p>
        </div>
      </li>
    </ol>
    <p v-if="error" role="alert" class="mb-0 mt-3 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg">{{ error }}</p>

    <template #footer>
      <CoreButton full-width :disabled="adding" @click="addLandlordSpace">{{ adding ? 'Ouverture de l\'espace…' : 'Ajouter l\'espace propriétaire' }}</CoreButton>
      <p class="mb-0 mt-2.5 text-center text-[13.5px] leading-[1.5] text-[var(--text-muted)]">
        Votre espace locataire reste disponible : vous passez de l'un à l'autre en haut de votre espace.
      </p>
    </template>
  </CoreModal>
</template>
