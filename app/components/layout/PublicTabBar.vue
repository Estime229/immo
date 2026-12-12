<script setup lang="ts">
import { MESSAGES_PATHS, publicTabs } from '~/utils/mobileNav'

/**
 * Onglets du site public sur mobile — pendant de la navigation du `SiteHeader` desktop. Le choix des
 * onglets (connecté ou non, rôle) est dans `publicTabs` (utils/mobileNav.ts), testé à part.
 */
const route = useRoute()
const user = useAuthUser()

/** Pastille de non-lus aussi sur le site public (Lot 56) : lue une fois à l'arrivée, remise à jour par la messagerie. */
const unread = useUnreadMessages()
onMounted(() => { if (user.value) unread.refresh() })
/** Retour à la page courante après la connexion. */
const loginTo = computed(() => (route.path === '/' ? '/connexion' : `/connexion?redirect=${encodeURIComponent(route.fullPath)}`))

/**
 * Visiteur : « Messages » et « Connexion » ouvrent la fenêtre de connexion au lieu de quitter la page
 * (sans `to`, l'onglet devient un bouton et la barre émet `select`). Après « Messages », on rejoint la
 * messagerie de son espace.
 */
const LOGIN_TABS = ['messages', 'connexion']
const tabs = computed(() => publicTabs(route.path, user.value?.role ?? null, { loginTo: loginTo.value, unread: unread.label.value })
  .map(t => (!user.value && LOGIN_TABS.includes(t.key) ? { ...t, to: undefined } : t)))

const { openAuth } = useAuthModal()
function onSelect(key: string) {
  if (key === 'messages') {
    openAuth({
      reason: 'lire vos messages',
      onSuccess: async () => {
        const role = user.value?.role
        const path = role ? MESSAGES_PATHS[role] : null
        if (path) await navigateTo(path)
      }
    })
  } else if (key === 'connexion') {
    openAuth()
  }
}
</script>

<template>
  <LayoutMobileTabBar :items="tabs" @select="onSelect" />
</template>
