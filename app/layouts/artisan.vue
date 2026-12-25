<script setup lang="ts">
import type { Component } from 'vue'
import { CircleUserRound, Hammer, House, MessageSquare, Wallet } from '@lucide/vue'
import type { MobileTab, NavIconName } from '~/utils/mobileNav'
import { ARTISAN_GROUPS, artisanGroupOf, type ArtisanGroup } from '~/utils/artisanNav'
import { groupBadge } from '~/utils/tenantNav'

const route = useRoute()
const currentUser = useAuthUser()

/* Messages non lus (Lot 55) : sondé toutes les 60 s, remis à jour dès qu'une conversation est lue. */
const unread = useUnreadMessages()
let stopUnread: (() => void) | null = null
onMounted(() => { stopUnread = unread.startPolling() })
onBeforeUnmount(() => stopUnread?.())

/**
 * Missions, Partenaires : mêmes composables que côté Pro/Locataire (voir
 * useLandlordNotificationBadge — appelle `/notifications` pour l'utilisateur courant, quel que
 * soit son rôle). Argent n'a pas de badge séparé : ses événements (« Paiement reçu ») sont
 * déjà tagués `artisan_request_id`, donc déjà comptés sous Missions — un badge distinct doublonnerait.
 */
const notifBadges: Record<string, ReturnType<typeof useLandlordNotificationBadge>> = {
  missions: useArtisanRequestBadge(),
  partenaires: usePartenairesBadge()
}
onMounted(() => { Object.values(notifBadges).forEach(b => b.refresh()) })

function navCount(n: { key: string; count?: string }) {
  if (n.key === 'messages') return unread.label.value
  if (n.key in notifBadges) {
    const c = notifBadges[n.key]!.count.value
    return c ? (c > 99 ? '99+' : String(c)) : ''
  }
  return n.count ?? ''
}
const currentKey = computed(() => ARTISAN_NAV_ITEMS.find(n => n.to === route.path)?.key ?? 'apercu')
const firstName = computed(() => currentUser.value?.first_name?.trim() ?? '')
const pageTitle = computed(() => (currentKey.value === 'apercu' ? `Bonjour ${firstName.value}`.trim() : ARTISAN_PAGE_TITLES[currentKey.value] ?? ''))
/** Titre d'onglet (Lot 56) : l'intitulé de la page, sinon celui de l'espace. */
useHead({ title: computed(() => ARTISAN_PAGE_TITLES[currentKey.value] || 'Espace artisan') })

/** Menu à 5 pages (voir ARTISAN_GROUPS) : chaque page ouvre sa première rubrique, les autres sont dans le sous-menu (onglets sur téléphone). */
const currentGroup = computed(() => artisanGroupOf(currentKey.value))
const itemByKey = (key: string) => ARTISAN_NAV_ITEMS.find(n => n.key === key)!
const groupTo = (g: { items: { key: string }[] }) => itemByKey(g.items[0]!.key).to
const countOfKey = (key: string) => navCount({ key })

const GROUP_ICON: Record<ArtisanGroup['key'], Component> = {
  accueil: House,
  interventions: Hammer,
  argent: Wallet,
  messages: MessageSquare,
  compte: CircleUserRound
}
const tabsOf = (g: ArtisanGroup) => g.items.map(i => ({ key: i.key, label: i.label, to: itemByKey(i.key).to, active: currentKey.value === i.key, badge: countOfKey(i.key) }))
/** Sous-menu de la barre latérale : aucun pour un groupe d'une seule page. */
const childrenOf = (g: ArtisanGroup) => { const tabs = tabsOf(g); return tabs.length > 1 ? tabs : [] }
const sidebarItems = computed(() => ARTISAN_GROUPS.map(g => ({
  key: g.key,
  label: g.label,
  to: groupTo(g),
  icon: GROUP_ICON[g.key],
  badge: groupBadge(g, countOfKey),
  active: currentGroup.value?.key === g.key,
  children: childrenOf(g)
})))

/** Onglets de la page, sous `lg`. */
const subTabs = computed(() => (currentGroup.value ? tabsOf(currentGroup.value) : []))

/** Barre d'onglets mobile : les cinq mêmes pages. « Interventions » (13 lettres) déborderait : « Travaux ». */
const MOBILE_LOOK: Record<ArtisanGroup['key'], { label: string; icon: NavIconName }> = {
  accueil: { label: 'Accueil', icon: 'grid' },
  interventions: { label: 'Travaux', icon: 'wrench' },
  argent: { label: 'Argent', icon: 'wallet' },
  messages: { label: 'Messages', icon: 'message' },
  compte: { label: 'Compte', icon: 'user' }
}
const mobileTabs = computed<MobileTab[]>(() => sidebarItems.value.map(i => ({ key: i.key, to: i.to, active: i.active, badge: i.badge || undefined, ...MOBILE_LOOK[i.key] })))

const displayName = computed(() => {
  const u = currentUser.value
  if (!u) return ''
  return `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email
})

/** Même cache que les pages (useArtisanProfile) : le sous-titre suit un métier modifié dans le profil. */
const { profile, trades, ensureLoaded, ensureTrades } = useArtisanProfile()
onMounted(() => {
  ensureLoaded()
  ensureTrades()
})

const identitySubtitle = computed(() => {
  const trade = trades.value.find(t => t.id === profile.value?.trade_reference_id)?.labels.fr
  const rating = profile.value?.reputation_score != null ? `${profile.value.reputation_score.toFixed(1).replace('.', ',')} / 5` : null
  return [trade, rating].filter(Boolean).join(' · ') || 'Artisan'
})
</script>

<template>
  <!-- Les cinq mêmes pages partout : barre latérale sur grand écran, barre d'onglets du bas sous lg. -->
  <div class="min-h-screen bg-[var(--surface-page)] [--inbox-offset:164px]">
    <LayoutSpaceSidebar
      class="hidden lg:block"
      space="artisan"
      brand="Artisan"
      :name="displayName || 'Artisan'"
      :subtitle="identitySubtitle"
      :avatar-url="currentUser?.avatar_url"
      :items="sidebarItems"
      label="Espace artisan"
    />

    <main class="min-w-0 lg:pl-[264px]">
      <LayoutAppDownloadBanner />
      <header class="sticky top-0 z-20 flex h-[70px] items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[rgba(250,248,244,.9)] px-4 backdrop-blur-[12px] sm:px-8 lg:h-[76px]">
        <div class="flex min-w-0 items-center gap-3">
          <h1 class="m-0 line-clamp-2 font-display text-[19px] font-bold leading-[1.15] tracking-[-.025em] sm:text-[22px] lg:text-[28px] lg:font-extrabold lg:tracking-[-.03em]">{{ pageTitle }}</h1>
        </div>
        <div class="flex flex-none items-center gap-2.5 sm:gap-4">
          <LayoutNotificationBell />
          <LayoutAccountMenu :name="displayName || 'Artisan'" color="var(--color-green-700)" />
        </div>
      </header>

      <div class="lg:max-w-[1720px] lg:px-8">
      <!-- Sur grand écran, ces rubriques sont dans la barre latérale. -->
      <LayoutSubTabs v-if="currentGroup && subTabs.length > 1" class="lg:hidden" :items="subTabs" :label="currentGroup.label" />

      <div class="w-full px-4 pb-[calc(var(--mobile-tabbar-space)+1.5rem)] pt-7 sm:px-8 lg:px-0 lg:pb-[60px]">
        <LayoutGuidePageHint />
        <slot />
      </div>
      </div>
    </main>

    <LayoutMobileTabBar :items="mobileTabs" />

    <ArtisanOffreModal />
    <ArtisanTerminerModal />
    <ArtisanRetraitModal />
  </div>
</template>
