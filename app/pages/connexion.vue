<script setup lang="ts">
import type { AuthResult } from '~/utils/sessionOutcome'
import type { UserRole as SignupRole } from '~/composables/useAuthRole'
import { roleHomePath } from '~/utils/roleRoutes'
import { safeRedirect } from '~/utils/onboarding'

/**
 * Page de connexion : photo et promesse à gauche (`AuthHeroPanel`), parcours à droite (`AuthFlow`) ;
 * la fenêtre de connexion en reprend les deux en miniature. Elle sert aux espaces protégés
 * (redirection du middleware), aux liens reçus
 * par email ou notification, à une session expirée et à « Publier mon bien » (`?role=bailleur`) ;
 * sur les pages publiques, les actions ouvrent plutôt la fenêtre de connexion (`useAuthModal`).
 */
// `guest-only` (Lot 56) : un compte déjà connecté ne revoit pas le formulaire.
definePageMeta({ layout: 'blank', middleware: 'guest-only' })

const route = useRoute()
const auth = useAuthApi()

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
    <AuthHeroPanel class="hidden lg:block" />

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
