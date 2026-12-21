<script setup lang="ts">
import { ownerSegmentLabel, spaceToggleAction, type SwitchableSpace } from '~/utils/spaceSwitch'

/**
 * Interrupteur `Locataire | Propriétaire`, toujours au même endroit : en haut de la barre latérale
 * des espaces locataire et propriétaire (grand écran) et en tête de leur menu mobile. Le segment
 * actif est l'espace courant. Avant, on changeait d'espace depuis le menu « Compte », l'île du site
 * public ou la page /louer, chacun avec ses propres mots.
 *
 * - Compte qui a déjà un rôle propriétaire : l'autre segment change le rôle actif puis ouvre l'espace.
 * - Compte seulement locataire : « Propriétaire » ouvre la fenêtre « Mettre un bien en location ».
 *
 * Les rôles viennent de useAccountRoles(), chargés par le layout à son montage ; s'ils ne le sont
 * pas encore au clic, on les attend.
 */
const props = defineProps<{ current: SwitchableSpace }>()

const auth = useAuthApi()
const { roles, load } = useAccountRoles()
const { open: offerLandlordSpace } = useBecomeLandlord()

const activeRole = computed(() => auth.user.value?.role)
const knownRoles = computed(() => roles.value ?? (activeRole.value ? [activeRole.value] : []))
const segments = computed<Array<{ space: SwitchableSpace; label: string }>>(() => [
  { space: 'locataire', label: 'Locataire' },
  { space: 'pro', label: ownerSegmentLabel(knownRoles.value, activeRole.value) }
])

const busy = ref(false)
const switchingTo = ref<SwitchableSpace | null>(null)
const error = ref('')

async function pick(target: SwitchableSpace) {
  if (busy.value || target === props.current) return
  busy.value = true
  error.value = ''
  try {
    const list = (await load()) ?? knownRoles.value
    const action = spaceToggleAction(target, props.current, list, activeRole.value)
    if (action.kind === 'offer') {
      offerLandlordSpace()
    } else if (action.kind !== 'none') {
      switchingTo.value = target
      if (action.kind === 'switch') await auth.switchRole(action.role)
      await navigateTo(action.path)
    }
  } catch {
    error.value = 'Le changement d\'espace a échoué. Réessayez.'
  } finally {
    busy.value = false
    switchingTo.value = null
  }
}
</script>

<template>
  <!-- L'admin n'a pas d'espace locataire ni propriétaire à lui : pas d'interrupteur s'il consulte ces pages. -->
  <div v-if="activeRole !== 'admin'">
    <div role="group" aria-label="Changer d'espace" class="grid grid-cols-2 gap-1 rounded-pill bg-white p-1 shadow-soft ring-1 ring-[var(--border-subtle)]">
      <button
        v-for="s in segments"
        :key="s.space"
        type="button"
        class="min-h-10 min-w-0 truncate rounded-pill px-2.5 text-[14px] font-bold transition-colors duration-[var(--duration-base)] disabled:cursor-wait"
        :class="s.space === current ? 'bg-green-700 text-white shadow-soft' : 'text-[var(--text-secondary)] hover:bg-sand-100 hover:text-[var(--text-primary)]'"
        :aria-pressed="s.space === current"
        :disabled="busy"
        @click="pick(s.space)"
      >
        {{ switchingTo === s.space ? 'Changement…' : s.label }}
      </button>
    </div>
    <p v-if="error" role="alert" class="mb-0 mt-1.5 px-2 text-[13px] font-semibold text-danger-fg">{{ error }}</p>
  </div>
</template>
