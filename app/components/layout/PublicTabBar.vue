<script setup lang="ts">
import { publicTabs } from '~/utils/mobileNav'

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

const tabs = computed(() => publicTabs(route.path, user.value?.role ?? null, { loginTo: loginTo.value, unread: unread.label.value }))
</script>

<template>
  <LayoutMobileTabBar :items="tabs" />
</template>
