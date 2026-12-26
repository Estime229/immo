<script setup lang="ts">
import { ArrowLeftRight, House, KeyRound } from '@lucide/vue'
import { ownerSegmentLabel, spaceToggleAction, type SwitchableSpace } from '~/utils/spaceSwitch'

/**
 * Carte d'espace `Locataire | Propriétaire`, toujours au même endroit : en haut de la barre latérale
 * des espaces locataire et propriétaire (grand écran) et en tête de leur menu mobile. Elle dit où
 * l'on est, et la ligne du dessous nomme l'autre espace ; toucher l'une ou l'autre y fait passer. Avant, on changeait d'espace depuis le menu « Compte », l'île du site
 * public ou la page /louer, chacun avec ses propres mots.
 *
 * - Compte qui a déjà un rôle propriétaire : la carte change le rôle actif puis ouvre l'espace.
 * - Compte seulement locataire : la carte ouvre la fenêtre « Mettre un bien en location ».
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
const ownerLabel = computed(() => ownerSegmentLabel(knownRoles.value, activeRole.value))
const currentLabel = computed(() => (props.current === 'locataire' ? 'Locataire' : ownerLabel.value))
const other = computed<SwitchableSpace>(() => (props.current === 'locataire' ? 'pro' : 'locataire'))
const otherLabel = computed(() => (other.value === 'locataire' ? 'Locataire' : ownerLabel.value))
const icon = computed(() => (props.current === 'locataire' ? KeyRound : House))

const busy = ref(false)
const switching = ref(false)
const error = ref('')

async function pick(target: SwitchableSpace) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const list = (await load()) ?? knownRoles.value
    const action = spaceToggleAction(target, props.current, list, activeRole.value)
    if (action.kind === 'offer') {
      offerLandlordSpace()
    } else if (action.kind !== 'none') {
      switching.value = true
      if (action.kind === 'switch') await auth.switchRole(action.role)
      await navigateTo(action.path)
    }
  } catch {
    error.value = 'Le changement d\'espace a échoué. Réessayez.'
  } finally {
    busy.value = false
    switching.value = false
  }
}
</script>

<template>
  <!-- L'admin n'a pas d'espace locataire ni propriétaire à lui : pas de carte s'il consulte ces pages. -->
  <div v-if="activeRole !== 'admin'">
    <button
      type="button"
      class="group block w-full text-left disabled:cursor-wait"
      :aria-label="`Espace ${currentLabel.toLowerCase()}. Passer à l’espace ${otherLabel.toLowerCase()}`"
      :title="`Passer à l’espace ${otherLabel.toLowerCase()}`"
      :disabled="busy"
      @click="pick(other)"
    >
      <span class="flex items-center gap-2.5 rounded-2xl bg-green-800 p-2.5 text-white shadow-soft transition-colors duration-[var(--duration-base)] group-hover:bg-green-900">
        <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/15">
          <component :is="icon" class="h-5 w-5" :stroke-width="2" aria-hidden="true" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-[12px] font-bold text-white/70">Vous êtes</span>
          <span class="block truncate font-display text-[17px] font-extrabold leading-tight">{{ switching ? 'Changement…' : currentLabel }}</span>
        </span>
        <span class="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-clay-500 transition-transform duration-[var(--duration-base)] group-hover:rotate-180 motion-reduce:transition-none">
          <ArrowLeftRight class="h-[18px] w-[18px]" :stroke-width="2.2" aria-hidden="true" />
        </span>
      </span>
      <span class="mt-1.5 block text-center text-[13px] font-bold text-[var(--text-secondary)] underline-offset-4 group-hover:text-clay-500 group-hover:underline">Passer côté {{ otherLabel.toLowerCase() }}</span>
    </button>
    <p v-if="error" role="alert" class="mb-0 mt-1.5 px-2 text-[13px] font-semibold text-danger-fg">{{ error }}</p>
  </div>
</template>
