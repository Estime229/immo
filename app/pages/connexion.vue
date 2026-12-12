<script setup lang="ts">
import type { AuthResult } from '~/utils/sessionOutcome'
import type { UserRole as SignupRole } from '~/composables/useAuthRole'
import { roleHomePath } from '~/utils/roleRoutes'
import { safeRedirect } from '~/utils/onboarding'

/**
 * Page de connexion : photo et promesse à gauche, parcours (`AuthFlow`, partagé avec la fenêtre de
 * connexion) à droite. Elle sert aux espaces protégés (redirection du middleware), aux liens reçus
 * par email ou notification, à une session expirée et à « Publier mon bien » (`?role=bailleur`) ;
 * sur les pages publiques, les actions ouvrent plutôt la fenêtre de connexion (`useAuthModal`).
 */
// `guest-only` (Lot 56) : un compte déjà connecté ne revoit pas le formulaire.
definePageMeta({ layout: 'blank', middleware: 'guest-only' })

const route = useRoute()
const auth = useAuthApi()

const HERO_IMAGES = ['/images/hero/hero-1.jpg', '/images/hero/hero-2.jpg', '/images/hero/hero-3.jpg']
const heroIndex = ref(0)
let heroTimer: ReturnType<typeof setInterval> | null = null

function startHeroTimer() {
  heroTimer = setInterval(() => { heroIndex.value = (heroIndex.value + 1) % HERO_IMAGES.length }, 5000)
}
function setHero(i: number) {
  heroIndex.value = i
  if (heroTimer) clearInterval(heroTimer)
  startHeroTimer()
}
onMounted(startHeroTimer)
onUnmounted(() => {
  if (heroTimer) clearInterval(heroTimer)
})

/** `?role=bailleur` (bouton de /louer) ou `?role=artisan` : le parcours d'inscription démarre sur le bon profil. */
const wantedRole = String(route.query.role ?? '')
const SIGNUP_ROLES: SignupRole[] = ['locataire', 'bailleur', 'artisan']
const initialRole = SIGNUP_ROLES.find(r => r === wantedRole) ?? null

async function onFinish(result: AuthResult) {
  if (result.kind === 'created') {
    await navigateTo(safeRedirect(route.query.redirect) ?? roleHomePath(result.role))
    return
  }
  if (wantedRole === 'bailleur' && !NON_SWITCH_ROLES.includes(result.user.role)) {
    await openLandlordSpace()
    return
  }
  // Redirige selon le rôle réel renvoyé par l'API — jamais le rôle choisi localement à l'étape signup.
  await navigateTo(safeRedirect(route.query.redirect) ?? roleHomePath(result.user.role))
}

/**
 * Venu de « Publier mon bien » (`?role=bailleur`) avec un compte existant, locataire ou artisan :
 * avant, il atterrissait dans son espace sans moyen de publier. Même bascule que /louer
 * (`POST /user/roles`, idempotent, puis `POST /auth/switch-role`). En cas d'échec, /louer
 * propose la même bascule avec son bouton.
 */
const NON_SWITCH_ROLES = ['landlord', 'agent', 'agency', 'admin']
async function openLandlordSpace() {
  try {
    await auth.addRole('landlord')
    await auth.switchRole('landlord')
    await navigateTo(safeRedirect(route.query.redirect) ?? '/pro')
  } catch {
    await navigateTo('/louer')
  }
}
</script>

<template>
  <div class="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_480px]">
    <div class="relative hidden items-end overflow-hidden bg-green-900 p-11 lg:flex">
      <div
        v-for="(src, i) in HERO_IMAGES"
        :key="src"
        class="absolute inset-0 bg-cover bg-center transition-opacity duration-700 ease-out"
        :style="{ backgroundImage: `url(${src})`, opacity: i === heroIndex ? 1 : 0 }"
      />
      <div class="absolute inset-0 bg-[image:linear-gradient(180deg,rgba(18,60,41,.15)_35%,rgba(18,60,41,.82)_100%)]" />
      <NuxtLink to="/" class="absolute left-11 top-9 z-10 flex items-center gap-2.5">
        <img src="/images/logo.png" alt="Ekaaro" class="h-8 w-8 rounded-[9px]" width="32" height="32">
        <span class="font-display text-[22px] font-extrabold tracking-[-.025em] text-white">ekaaro</span>
      </NuxtLink>
      <div class="relative z-10">
        <p class="m-0 max-w-[440px] font-display text-[34px] font-bold leading-[1.12] tracking-[-.03em] text-white">
          La caution du locataire ne dort jamais chez le propriétaire.
        </p>
        <p class="mb-0 mt-3.5 max-w-[400px] text-[16px] text-white/[.82]">
          Elle est versée à Ekaaro, pas au propriétaire, et Ekaaro la garde pendant tout le bail.
        </p>
      </div>
      <div class="absolute bottom-11 right-11 z-10 flex gap-1.5">
        <button
          v-for="(src, i) in HERO_IMAGES"
          :key="src"
          type="button"
          class="h-1.5 rounded-pill transition-[width,background-color]"
          :class="i === heroIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/45'"
          @click="setHero(i)"
        />
      </div>
    </div>

    <div class="flex flex-col justify-center overflow-y-auto bg-white px-6 py-11 sm:px-[52px]">
      <!-- Mobile : le panneau photo est masqué, la marque (et le retour à l'accueil) passe en tête du formulaire. -->
      <NuxtLink to="/" class="mb-9 flex w-fit items-center gap-2.5 lg:hidden" aria-label="Accueil Ekaaro">
        <img src="/images/logo.png" alt="" class="h-8 w-8 rounded-[9px]" width="32" height="32">
        <span class="font-display text-[22px] font-extrabold tracking-[-.025em] text-green-900">ekaaro</span>
      </NuxtLink>
      <AuthFlow :finish="onFinish" :initial-role="initialRole" />
    </div>
  </div>
</template>
