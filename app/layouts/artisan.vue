<script setup lang="ts">
import type { Component } from 'vue'
import { CircleUserRound, Hammer, LayoutGrid, MessageSquare, Receipt } from '@lucide/vue'
import type { MobileTab } from '~/utils/mobileNav'
import { ARTISAN_GROUPS, artisanGroupOf, type ArtisanGroup } from '~/utils/artisanNav'
import { groupBadge } from '~/utils/tenantNav'

const route = useRoute()
const drawerOpen = ref(false)
const currentUser = useAuthUser()

/* Messages non lus (Lot 55) : sondé toutes les 60 s, remis à jour dès qu'une conversation est lue. */
const unread = useUnreadMessages()
let stopUnread: (() => void) | null = null
onMounted(() => { stopUnread = unread.startPolling() })
onBeforeUnmount(() => stopUnread?.())

/**
 * Missions, Partenaires : mêmes composables que côté Pro/Locataire (voir
 * useLandlordNotificationBadge — appelle `/notifications` pour l'utilisateur courant, quel que
 * soit son rôle). Facturation n'a pas de badge séparé : ses événements (« Paiement reçu ») sont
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
const pageTitle = computed(() => ARTISAN_PAGE_TITLES[currentKey.value] ?? '')
/** Titre d'onglet (Lot 56) : l'intitulé de la page, sinon celui de l'espace. */
useHead({ title: computed(() => pageTitle.value || 'Espace artisan') })

watch(() => route.path, () => { drawerOpen.value = false })

/** Menu à 5 pages (voir ARTISAN_GROUPS) : chaque page ouvre sa première rubrique, les autres sont des onglets. */
const currentGroup = computed(() => artisanGroupOf(currentKey.value))
const itemByKey = (key: string) => ARTISAN_NAV_ITEMS.find(n => n.key === key)!
const groupTo = (g: { items: { key: string }[] }) => itemByKey(g.items[0]!.key).to
const countOfKey = (key: string) => navCount({ key })

/** Barre latérale (grand écran) : une entrée par page, chacune avec sa tuile pastel. */
const GROUP_LOOK: Record<ArtisanGroup['key'], { icon: Component; tone: string }> = {
  apercu: { icon: LayoutGrid, tone: 'bg-tile-green text-tile-green-ink' },
  interventions: { icon: Hammer, tone: 'bg-tile-clay text-tile-clay-ink' },
  facturation: { icon: Receipt, tone: 'bg-tile-sun text-tile-sun-ink' },
  messages: { icon: MessageSquare, tone: 'bg-tile-sky text-tile-sky-ink' },
  compte: { icon: CircleUserRound, tone: 'bg-tile-sand text-tile-sand-ink' }
}
const sidebarItems = computed(() => ARTISAN_GROUPS.map(g => ({
  key: g.key,
  label: g.label,
  to: groupTo(g),
  ...GROUP_LOOK[g.key],
  badge: groupBadge(g, countOfKey),
  active: currentGroup.value?.key === g.key
})))

/** Barre d'onglets mobile — l'artisan n'a pas de messagerie : Planning et Facturation à la place. */
const MOBILE_SHORTCUTS = [
  { key: 'apercu', label: 'Aperçu', icon: 'grid' },
  // « Interventions » (13 lettres) déborde de l'onglet à 390 px : libellé court, la page s'intitule « Mes interventions ».
  { key: 'missions', label: 'Travaux', icon: 'wrench' },
  // Lot 56 : la messagerie (négociation des offres) plutôt que le planning, qui reste dans le menu.
  { key: 'messages', label: 'Messages', icon: 'message' },
  { key: 'facturation', label: 'Factures', icon: 'receipt' }
] as const
const mobileTabs = computed<MobileTab[]>(() => {
  const tabs: MobileTab[] = MOBILE_SHORTCUTS.map(t => ({ ...t, to: ARTISAN_NAV_ITEMS.find(n => n.key === t.key)!.to, active: !drawerOpen.value && currentKey.value === t.key, badge: navCount(t) || undefined }))
  tabs.push({ key: 'menu', label: 'Menu', icon: 'menu', active: drawerOpen.value || !tabs.some(t => t.active) })
  return tabs
})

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
  <!-- Grand écran : barre latérale façon Veep (une entrée par page), barre de titre, rubriques en onglets soulignés.
  Sous lg : tiroir « Menu » et barre d'onglets du bas. -->
  <div class="min-h-screen bg-[var(--surface-page)] [--inbox-offset:164px]">
    <div v-if="drawerOpen" class="fixed inset-0 z-40 bg-black/50 lg:hidden" @click="drawerOpen = false" />

    <aside
      class="fixed inset-y-0 left-0 z-50 h-screen w-[250px] border-r border-[var(--border-subtle)] bg-white transition-transform duration-200 lg:hidden"
      :class="drawerOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <!-- Défilement interne sur ce div, séparé de l'<aside> sticky : un `position: sticky`
      qui défile son propre overflow ne se repeint pas (bug de rendu Chromium/WebKit
      constaté en direct — le scrollTop change mais rien ne bouge à l'écran tant qu'un
      autre reflow n'intervient pas). Les deux rôles doivent être sur des éléments différents. -->
      <div class="flex h-full flex-col gap-1.5 overflow-y-auto p-3.5">
      <NuxtLink to="/" class="flex items-center gap-2.5 px-2 pb-3">
        <img src="/images/logo.png" alt="Ekaaro" class="h-[30px] w-[30px] rounded-sm" width="30" height="30">
        <span class="font-display text-xl font-extrabold tracking-[-.025em] text-green-900">ekaaro <span class="text-[13px] font-bold tracking-normal text-info-fg">Artisan</span></span>
      </NuxtLink>

      <div class="mb-1.5 flex items-center gap-2.5 rounded-lg bg-[var(--surface-page)] p-2.5">
        <CoreAvatar :name="displayName || 'Artisan'" :avatar-url="currentUser?.avatar_url" :size="40" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[15px] font-bold">{{ displayName }}</p>
          <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ identitySubtitle }}</p>
        </div>
      </div>
      <LayoutVerificationCard space="artisan" />

      <template v-for="g in ARTISAN_GROUPS" :key="g.key">
        <p v-if="g.items.length > 1" class="mb-1 ml-2.5 mt-3 text-[13px] font-black uppercase tracking-[.07em] text-[var(--text-faint)]">{{ g.label }}</p>
        <NuxtLink
          v-for="i in g.items"
          :key="i.key"
          :to="itemByKey(i.key).to"
          class="flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left text-[15px] font-semibold transition-all"
          :class="currentKey === i.key ? 'bg-green-50 text-green-800' : 'bg-transparent text-[var(--text-secondary)] hover:bg-sand-50'"
        >
          <component :is="itemByKey(i.key).icon" class="h-[17px] w-[17px] flex-none" :stroke-width="1.9" aria-hidden="true" />
          <span class="flex-1">{{ g.items.length > 1 ? itemByKey(i.key).label : g.label }}</span>
          <span v-if="navCount(itemByKey(i.key))" class="rounded-pill bg-clay-500 px-2 py-0.5 text-[12px] font-black text-white">{{ navCount(itemByKey(i.key)) }}</span>
        </NuxtLink>
      </template>
      </div>
    </aside>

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

      <div class="lg:max-w-[1240px] lg:px-8">
      <!-- Rubriques de la page (tous écrans) : onglets soulignés du groupe courant, quand il en a plusieurs.
      Soulignés et non en pastilles : les pastilles restent réservées aux filtres, à l'intérieur des pages. -->
      <nav v-if="currentGroup && currentGroup.items.length > 1" class="flex items-center gap-6 overflow-x-auto border-b border-[var(--border-subtle)] px-4 sm:px-8 lg:px-0 lg:pt-2" :aria-label="currentGroup.label">
        <NuxtLink
          v-for="i in currentGroup.items"
          :key="i.key"
          :to="itemByKey(i.key).to"
          class="-mb-px flex flex-none items-center gap-1.5 whitespace-nowrap border-b-[2.5px] pb-3 pt-3.5 text-[15px] font-bold transition-colors"
          :class="currentKey === i.key ? 'border-green-700 text-green-900' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'"
          :aria-current="currentKey === i.key ? 'page' : undefined"
        >
          {{ i.label }}
          <span v-if="navCount(itemByKey(i.key))" class="rounded-pill bg-clay-500 px-1.5 py-px text-[12px] font-black text-white">{{ navCount(itemByKey(i.key)) }}</span>
        </NuxtLink>
      </nav>

      <div class="w-full px-4 pb-[calc(var(--mobile-tabbar-space)+1.5rem)] pt-7 sm:px-8 lg:px-0 lg:pb-[60px]">
        <LayoutGuidePageHint />
        <slot />
      </div>
      </div>
    </main>

    <LayoutMobileTabBar :items="mobileTabs" @select="drawerOpen = !drawerOpen" />

    <ArtisanOffreModal />
    <ArtisanTerminerModal />
    <ArtisanRetraitModal />
  </div>
</template>
