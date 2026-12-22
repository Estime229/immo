<script setup lang="ts">
import { ArrowLeftRight, CircleHelp, Globe, UserRound } from '@lucide/vue'
import type { UserRole } from '~/types/auth'
import { accountLinks } from '~/utils/accountMenu'
import { roleHomePath } from '~/utils/roleRoutes'
import { menuSwitchRoles, spaceName } from '~/utils/spaceSwitch'
/**
 * Menu du compte des espaces connectés — pilule « Compte + avatar » : un avatar seul ne se lisait
 * pas comme cliquable, et le mot dit ce que le bouton ouvre (changer d'espace, aide, déconnexion).
 */
interface Props {
  name: string
  color?: string
  /**
   * Espace doté d'une barre latérale visible à partir de `lg` (espace pro) : sur
   * grand écran, les trois traits y faisaient doublon avec la navigation déjà
   * affichée et se lisaient comme un second menu. Le bouton se réduit alors à
   * l'avatar cerclé, toujours cliquable ; sous `lg` (tiroir fermé) la pilule
   * reste entière. Désactivé par défaut : l'en-tête public garde sa pilule.
   */
  withSidebar?: boolean
  /**
   * L'espace affiche l'interrupteur `Locataire | Propriétaire` (layouts locataire et pro) : le menu
   * ne propose plus ces deux espaces, seulement les autres rôles du compte (l'artisan, par exemple).
   */
  spaceToggle?: boolean
}
const props = withDefaults(defineProps<Props>(), { color: 'var(--color-green-700)', withSidebar: false, spaceToggle: false })

const auth = useAuthApi()
const open = ref(false)

/** Page Aide de l'espace courant (WhatsApp, fiches courtes, questions fréquentes). */
const route = useRoute()
const helpPath = computed(() => {
  const space = route.path.split('/')[1]
  return space === 'locataire' || space === 'pro' || space === 'artisan' ? `/${space}/guide` : '/faq'
})
const profilePath = computed(() => accountLinks(auth.user.value?.role ?? 'tenant').find(l => l.key === 'profil')?.to)

/**
 * Comptes à plusieurs rôles : GET /auth/roles, partagé avec l'interrupteur des espaces
 * (useAccountRoles). Les layouts locataire et pro le chargent à leur montage ; ailleurs (espace
 * artisan), il est lu à la première ouverture du menu. Sans la liste, le menu garde l'aide et la
 * déconnexion.
 */
const { roles, load: loadRoles } = useAccountRoles()
const otherRoles = computed(() => menuSwitchRoles(roles.value ?? [], auth.user.value?.role, props.spaceToggle))
const switchingRole = ref(false)
const switchError = ref('')

function toggle() {
  open.value = !open.value
  if (open.value && auth.user.value) void loadRoles()
}

async function pickRole(role: UserRole) {
  if (switchingRole.value) return
  switchingRole.value = true
  switchError.value = ''
  try {
    await auth.switchRole(role)
    open.value = false
    await navigateTo(roleHomePath(role))
  } catch {
    switchError.value = 'Le changement d\'espace a échoué. Réessayez.'
  } finally {
    switchingRole.value = false
  }
}

async function handleLogout() {
  open.value = false
  await auth.logout()
  navigateTo('/')
}
</script>

<template>
  <div class="relative">
    <!-- Le mot « Compte » plutôt que trois traits : sur mobile, l'onglet « Menu » de la barre du bas
         ouvre déjà les pages de l'espace, et deux boutons « menu » se confondaient. -->
    <button
      type="button"
      class="relative flex min-h-11 items-center gap-2 rounded-pill border bg-white py-[5px] pl-[13px] pr-[6px] shadow-card transition-[box-shadow,border-color] duration-[var(--duration-base)] hover:shadow-raised"
      :class="[open ? 'border-green-600 shadow-raised' : 'border-[var(--border-default)]', withSidebar ? 'lg:gap-0 lg:py-[3px] lg:pl-[3px] lg:pr-[3px]' : '']"
      :aria-expanded="open"
      @click="toggle"
    >
      <span class="text-[15px] font-bold text-sand-900" :class="withSidebar ? 'lg:hidden' : ''">Compte</span>
      <CoreAvatar :name="name" :avatar-url="auth.user.value?.avatar_url" :size="32" :color="color" />
    </button>
    <template v-if="open">
      <div class="fixed inset-0 z-40" @click="open = false" />
      <div class="absolute right-0 top-full z-50 mt-2 w-72 animate-[im-rise_.2s_ease_both] rounded-xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-panel">
        <!-- Sur téléphone, l'interrupteur `Locataire | Propriétaire` des espaces qui en ont un. -->
        <div v-if="$slots.top" class="mb-2 lg:hidden"><slot name="top" /></div>
        <template v-if="otherRoles.length">
          <p class="mb-1 mt-1 px-3.5 text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Basculer vers</p>
          <button
            v-for="r in otherRoles"
            :key="r"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-[15px] font-semibold hover:bg-sand-100 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="switchingRole"
            @click="pickRole(r)"
          >
            <ArrowLeftRight class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" />
            {{ switchingRole ? 'Changement…' : spaceName(r) }}
          </button>
          <p v-if="switchError" class="m-0 px-3.5 pb-1.5 text-[13px] font-semibold text-danger-fg">{{ switchError }}</p>
          <div class="my-1.5 h-px bg-sand-200" />
        </template>
        <NuxtLink v-if="profilePath" :to="profilePath" class="flex w-full items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-[15px] font-semibold hover:bg-sand-100" @click="open = false">
          <UserRound class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          Profil
        </NuxtLink>
        <NuxtLink to="/" class="flex w-full items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-[15px] font-semibold hover:bg-sand-100" @click="open = false">
          <Globe class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          Retour au site
        </NuxtLink>
        <NuxtLink :to="helpPath" class="flex w-full items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-[15px] font-semibold hover:bg-sand-100" @click="open = false">
          <CircleHelp class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          Aide
        </NuxtLink>
        <div class="my-1.5 h-px bg-sand-200" />
        <button type="button" class="block w-full rounded-md px-3.5 py-2.5 text-left text-[15px] font-bold text-danger-fg hover:bg-sand-100" @click="handleLogout">
          Se déconnecter
        </button>
      </div>
    </template>
  </div>
</template>
