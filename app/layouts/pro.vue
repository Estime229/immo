<script setup lang="ts">
import type { Component } from 'vue'
import { Building2, CircleUserRound, House, KeyRound, MessageSquare, UserCog, UsersRound, Wallet } from '@lucide/vue'
import { visitBucket } from '~/utils/visits'
import type { MobileTab } from '~/utils/mobileNav'
import { navBadgeLabel, navKeyForPath, proGroupOf, TENANT_TABS, tenantsBadgeCount, visibleProGroups, type ProGroup } from '~/utils/proNav'
import { groupBadge } from '~/utils/tenantNav'
import { isOwnerRole, spaceName } from '~/utils/spaceSwitch'
const route = useRoute()
const currentUser = useAuthUser()
const teamSwitch = useTeamSwitch()
const displayName = computed(() => {
  const u = currentUser.value
  if (!u) return ''
  return `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email
})
/**
 * Rubriques dont l'action principale est refusée par l'API sans vérification
 * (publier/modifier un bien, demander un artisan) : un cadenas discret, la page
 * reste consultable — les boutons concernés ouvrent la fenêtre explicative.
 */
const { canAct: identityVerified } = useVerification()
const LOCKED_NAV = new Set(['biens', 'artisans'])
const roleLabel = computed(() => {
  const r = currentUser.value?.role
  const labels: Record<string, string> = { landlord: 'Propriétaire', agent: 'Agent', agency: 'Agence', admin: 'Admin' }
  return (r && labels[r]) || 'Propriétaire'
})
/**
 * Nom de l'espace (titre d'onglet, nom de la navigation) : « Espace propriétaire », ou « Espace
 * agence » / « Espace agent » pour un compte créé par l'admin — plus « Espace pro » (vocabulaire
 * unique, voir utils/spaceSwitch.ts).
 */
const spaceLabel = computed(() => {
  const r = currentUser.value?.role
  return spaceName(r && isOwnerRole(r) ? r : 'landlord')
})

/** Rôles du compte, pour l'interrupteur `Locataire | Propriétaire` et le menu « Compte » : lus une fois, sans bloquer l'affichage. */
const accountRoles = useAccountRoles()
onMounted(() => { void accountRoles.load() })

/** Drapeau V1 : sans `proAdvanced`, Artisans sort du menu (barre latérale et tiroir mobile) ; Mandats n'y est jamais (`hidden`, utils/proNav.ts). */
const proAdvanced = useProAdvanced()
/** Menu : voir PRO_GROUPS. Chaque page ouvre sa première rubrique, les autres sont en sous-menu (onglets sur téléphone). */
const navGroups = computed(() => visibleProGroups(proAdvanced.value))
const ALL_NAV_ITEMS = NAV_GROUPS.flatMap(g => [...g.items])

/**
 * Sous-pages (`/pro/biens/ajouter`, `/pro/biens/fiche`…) rattachées à leur rubrique — avant, tout s'affichait « Accueil ».
 * Calculé sur toutes les entrées, masquées comprises : `/pro/mandats` ouverte par son URL garde le titre « Mandats ».
 */
const currentKey = computed(() => navKeyForPath(ALL_NAV_ITEMS, route.path))
/** Sous-pages qui ont leur propre titre (avant : « Créer un bail » s'affichait « Baux »). */
const SUB_PAGE_TITLES: Array<[RegExp, string]> = [
  [/^\/pro\/biens\/ajouter$/, PAGE_TITLES.addBien!],
  [/^\/pro\/biens\/fiche/, PAGE_TITLES.bienFiche!],
  [/^\/pro\/baux\/nouveau$/, PAGE_TITLES.newBail!],
  [/^\/pro\/baux\/[^/]+$/, 'Bail'],
  [/^\/pro\/signalements\/[^/]+$/, 'Signalement'],
  [/^\/pro\/reservations\/codes-promo$/, 'Codes promo'],
  [/^\/pro\/reservations\/[^/]+$/, 'Séjour'],
  [/^\/pro\/candidatures\/[^/]+$/, 'Candidature'],
  [/^\/pro\/visites\/[^/]+$/, 'Visite'],
  [/^\/pro\/demandes\/[^/]+$/, 'Demande']
]
const firstName = computed(() => currentUser.value?.first_name?.trim() ?? '')
/** Vue ouverte sous « Candidats » (Candidatures, Visites, Demandes) : elle donne son nom à la page. */
const tenantTab = computed(() => TENANT_TABS.find(t => t.to === route.path))
const pageTitle = computed(() => tenantTab.value?.label ?? SUB_PAGE_TITLES.find(([re]) => re.test(route.path))?.[1] ?? PAGE_TITLES[currentKey.value] ?? '')
/**
 * Titre d'onglet (Lot 56) : l'intitulé de la page, sinon celui de l'espace.
 */
useHead({ title: computed(() => pageTitle.value || spaceLabel.value) })

/**
 * Compteurs du menu : jusqu'au Lot 47 ils étaient écrits en dur (« 1 » sur
 * Demandes, Baux, Mandats, Signalements, Messages, pour tout compte). Seul le
 * nombre de demandes ouvertes est calculé ici, depuis l'API ; les autres
 * restent vides tant qu'ils ne sont pas branchés sur une vraie donnée.
 * Demandes, Visites et Candidatures vont dans `useProTenantCounts()` : ils
 * nourrissent à la fois le badge cumulé « Candidats » et les onglets de ces pages.
 */
const housingRequestsApi = useHousingRequestsApi()
const visitsApi = useVisitsApi()
const rentalApi = useRentalRequestsApi()
const tenantCounts = useProTenantCounts()
onMounted(async () => {
  // Plus de compteur « Mandats » : la rubrique est retirée du menu (voir `ProNavItem.hidden`, utils/proNav.ts).
  const [open, visits, rental] = await Promise.allSettled([
    housingRequestsApi.fetchOpen({ limit: 1 }),
    visitsApi.fetchMine('landlord'),
    rentalApi.fetchMine('landlord')
  ])
  // Le propriétaire n'est pas notifié d'une nouvelle candidature (#66) : le compteur est son seul signal.
  if (rental.status === 'fulfilled') tenantCounts.set('candidatures', rental.value.filter(r => r.status === 'pending').length)
  // pas de compteur plutôt qu'un faux en cas d'échec
  if (open.status === 'fulfilled') tenantCounts.set('demandes', open.value.total)
  if (visits.status === 'fulfilled') tenantCounts.set('visites', visits.value.filter(v => visitBucket(v) === 'todo').length)
})
/* Messages non lus (Lot 55) : sondé toutes les 60 s, remis à jour dès qu'une conversation est lue. */
const unread = useUnreadMessages()
let stopUnread: (() => void) | null = null
onMounted(() => { stopUnread = unread.startPolling() })
onBeforeUnmount(() => stopUnread?.())

/**
 * Réservations, Baux, États des lieux, Signalements, Artisans, Wallet, Tarifs : aucun n'a de
 * statut « en attente de moi » exploitable côté API (voir useLandlordNotificationBadge) —
 * dérivés des notifications non lues. Demandes et Candidatures gardent leur compteur API
 * (`tenantCounts` ci-dessus) — c'est leur seul signal fiable (#66 pour les candidatures).
 */
const notifBadges: Record<string, ReturnType<typeof useLandlordNotificationBadge>> = {
  reservations: useLandlordReservationsBadge(),
  baux: useLandlordBauxBadge(),
  edl: useLandlordEdlBadge(),
  signalements: useLandlordSignalementsBadge(),
  // Deux clés : la page « Artisans » du Pro réunit interventions (artisan_request_id) et partenariats (partnership_id) en un seul onglet-conteneur.
  artisans: useLandlordNotificationBadge(['artisan_request_id', 'partnership_id']),
  wallet: useWalletBadge(),
  tarifs: useLandlordTarifsBadge()
}
onMounted(() => { Object.values(notifBadges).forEach(b => b.refresh()) })

function liveCount(key: string) {
  if (key === 'messages') return unread.label.value
  if (key in notifBadges) return navBadgeLabel(notifBadges[key]!.count.value)
  // Demandes + visites à traiter + candidatures en attente : ce qui attend le propriétaire sous « Candidats ».
  if (key === 'locataires') return navBadgeLabel(tenantsBadgeCount(tenantCounts.counts.value))
  return ''
}

const drawerOpen = ref(false)

const itemByKey = (key: string) => ALL_NAV_ITEMS.find(n => n.key === key)!
const currentGroup = computed(() => proGroupOf(currentKey.value, proAdvanced.value))
const groupTo = (g: { items: { key: string }[] }) => itemByKey(g.items[0]!.key).to

/**
 * Rubriques d'un groupe : sous-menu de la barre latérale, onglets sous `lg`. « Candidats » y est déployée en ses trois vues (Demandes, Visites,
 * Candidatures, avec leurs compteurs) : une seule rangée d'onglets, au lieu de celle du groupe
 * suivie d'une seconde rangée propre à ces trois pages. Chaque vue garde son URL.
 */
const tabsOf = (g: ProGroup) => g.items.flatMap((i) => {
  if (i.key === 'locataires') {
    return TENANT_TABS.map(t => ({ key: t.key, label: t.label, to: t.to, active: route.path === t.to || route.path.startsWith(`${t.to}/`), badge: navBadgeLabel(tenantCounts.counts.value[t.key]), locked: false }))
  }
  const to = itemByKey(i.key).to
  return [{ key: i.key, label: i.label, to, active: currentKey.value === i.key, badge: liveCount(i.key), locked: !identityVerified.value && LOCKED_NAV.has(i.key) }]
})
const subTabs = computed(() => (currentGroup.value ? tabsOf(currentGroup.value) : []))
/** Aucun sous-menu pour un groupe d'une seule page. */
const childrenOf = (g: ProGroup) => { const tabs = tabsOf(g); return tabs.length > 1 ? tabs : [] }

const GROUP_ICON: Record<ProGroup['key'], Component> = {
  accueil: House,
  biens: Building2,
  candidats: UsersRound,
  locations: KeyRound,
  reseau: UserCog,
  argent: Wallet,
  messages: MessageSquare,
  compte: CircleUserRound
}
/** Barre latérale (grand écran) : « Compte » n'y est pas, le bouton de l'en-tête y mène déjà. */
const sidebarItems = computed(() => navGroups.value.filter(g => g.key !== 'compte').map(g => ({
  key: g.key,
  label: g.label,
  to: groupTo(g),
  icon: GROUP_ICON[g.key],
  badge: groupBadge(g, liveCount),
  active: currentGroup.value?.key === g.key,
  children: childrenOf(g)
})))
/** Carte d'identité de la barre latérale : l'équipe pour laquelle on agit, sinon le rôle du compte. */
const identitySubtitle = computed(() => {
  const team = teamSwitch.activeTeam.value
  return team ? `Pour l'équipe ${team.team.name}` : roleLabel.value
})

watch(() => route.path, () => { drawerOpen.value = false })

/** Barre d'onglets mobile : quatre pages du quotidien, et « Menu » pour le reste (argent, messages, compte). */
const MOBILE_SHORTCUTS = [
  { key: 'accueil', label: 'Accueil', icon: 'grid' },
  { key: 'biens', label: 'Biens', icon: 'building' },
  { key: 'candidats', label: 'Candidats', icon: 'inbox' },
  { key: 'locations', label: 'Locations', icon: 'key' }
] as const
const mobileTabs = computed<MobileTab[]>(() => {
  const tabs: MobileTab[] = MOBILE_SHORTCUTS.map((t) => {
    const item = sidebarItems.value.find(i => i.key === t.key)!
    return { ...t, to: item.to, active: !drawerOpen.value && item.active, badge: item.badge || undefined }
  })
  // Les messages non lus ne sont plus dans la barre : la pastille passe sur « Menu ».
  tabs.push({ key: 'menu', label: 'Menu', icon: 'menu', active: drawerOpen.value || !tabs.some(t => t.active), badge: unread.label.value || undefined })
  return tabs
})
</script>

<template>
  <!-- Grand écran : barre latérale façon Veep (une entrée par page), rubriques en sous-menu, barre de titre.
  Sous lg : tiroir « Menu » et barre d'onglets du bas. -->
  <div class="min-h-screen bg-[var(--surface-page)] [--inbox-offset:164px]">
    <div v-if="drawerOpen" class="fixed inset-0 z-40 bg-black/50 lg:hidden" @click="drawerOpen = false" />

    <aside
      class="fixed inset-y-0 left-0 z-50 h-screen w-[270px] border-r border-[var(--border-subtle)] bg-white transition-transform duration-200 lg:hidden"
      :class="drawerOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <!-- Défilement interne sur ce div, séparé de l'<aside> sticky : un `position: sticky`
      qui défile son propre overflow ne se repeint pas (bug de rendu Chromium/WebKit
      constaté en direct — le scrollTop change mais rien ne bouge à l'écran tant qu'un
      autre reflow n'intervient pas). Les deux rôles doivent être sur des éléments différents. -->
      <div class="flex h-full flex-col gap-1.5 overflow-y-auto p-3.5">
      <NuxtLink to="/" class="flex items-center gap-2.5 px-2 pb-3">
        <img src="/images/logo.png" alt="Ekaaro" class="h-[30px] w-[30px] rounded-sm" width="30" height="30">
        <span class="font-display text-xl font-extrabold tracking-[-.025em] text-green-900">ekaaro</span>
      </NuxtLink>
      <!-- En tête du menu mobile, comme en haut de la barre latérale sur grand écran. -->
      <LayoutSpaceToggle current="pro" class="mb-2" />

      <div class="flex items-center gap-2.5 rounded-lg bg-[var(--surface-page)] p-2.5">
        <CoreAvatar :name="displayName" :avatar-url="currentUser?.avatar_url" :size="40" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[15px] font-bold">{{ displayName }}</p>
          <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ roleLabel }}</p>
        </div>
      </div>
      <LayoutVerificationCard space="pro" />

      <template v-for="g in navGroups" :key="g.key">
        <p v-if="g.items.length > 1" class="mb-1 ml-2.5 mt-3.5 text-[13px] font-black uppercase tracking-[.07em] text-[var(--text-faint)]">{{ g.label }}</p>
        <NuxtLink
          v-for="i in g.items"
          :key="i.key"
          :to="itemByKey(i.key).to"
          class="flex w-full items-center gap-2.5 rounded-sm px-3 py-2.5 text-left text-[15px] font-semibold transition-all"
          :class="[currentKey === i.key ? 'bg-green-50 text-green-800' : 'bg-transparent text-[var(--text-secondary)] hover:bg-sand-50', g.items.length === 1 && g.key !== 'accueil' ? 'mt-3' : '']"
        >
          <component :is="itemByKey(i.key).icon" class="h-[17px] w-[17px] flex-none" :stroke-width="1.9" aria-hidden="true" />
          <span class="flex-1">{{ g.items.length > 1 ? itemByKey(i.key).label : g.label }}</span>
          <CoreLockIcon v-if="!identityVerified && LOCKED_NAV.has(i.key)" :size="12" class="text-[var(--text-faint)]" />
          <span v-if="liveCount(i.key)" class="rounded-pill bg-clay-500 px-[7px] py-0.5 text-[12px] font-black text-white">{{ liveCount(i.key) }}</span>
        </NuxtLink>
      </template>
      </div>
    </aside>

    <!-- Plus de marque « Pro » à côté du logo : l'interrupteur, juste en dessous, dit déjà dans quel espace on est. -->
    <LayoutSpaceSidebar
      class="hidden lg:block"
      space="pro"
      :name="displayName"
      :subtitle="identitySubtitle"
      :avatar-url="currentUser?.avatar_url"
      :items="sidebarItems"
      :label="spaceLabel"
    >
      <template #top>
        <LayoutSpaceToggle current="pro" />
      </template>
    </LayoutSpaceSidebar>

    <main class="min-w-0 lg:pl-[264px]">
      <LayoutAppDownloadBanner />
      <header class="sticky top-0 z-20 flex h-[70px] items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[rgba(250,248,244,.9)] px-4 backdrop-blur-[12px] sm:px-8 lg:h-[76px]">
        <div class="flex min-w-0 items-center gap-3.5">
          <h1 class="m-0 line-clamp-2 font-display text-[19px] font-bold leading-[1.15] tracking-[-.025em] sm:text-[22px] lg:text-[28px] lg:font-extrabold lg:tracking-[-.03em]">{{ currentKey === 'apercu' ? `Bonjour ${firstName}` : pageTitle }}</h1>
        </div>
        <div class="flex flex-none items-center gap-3">
          <LayoutTeamSwitcher />
          <LayoutNotificationBell />
          <LayoutAccountMenu :name="displayName" color="var(--color-green-700)" space-toggle>
            <template #top><LayoutSpaceToggle current="pro" /></template>
          </LayoutAccountMenu>
        </div>
      </header>

      <div class="lg:max-w-[1720px] lg:px-8">
      <!-- Sur grand écran, ces rubriques sont dans la barre latérale, sauf « Compte », qui n'y est pas. -->
      <LayoutSubTabs v-if="currentGroup && subTabs.length > 1" :class="currentGroup.key === 'compte' ? '' : 'lg:hidden'" :items="subTabs" :label="currentGroup.label" />

      <div class="w-full px-4 pb-[calc(var(--mobile-tabbar-space)+1.5rem)] pt-7 sm:px-8 lg:px-0 lg:pb-[60px]">
        <p v-if="teamSwitch.activeTeam.value" class="mb-5 mt-0 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-green-200 bg-green-50 px-4 py-2.5 text-[14px] text-green-900">
          <span>Vous agissez pour l'équipe <strong>{{ teamSwitch.activeTeam.value.team.name }}</strong> : seuls les biens qui vous sont assignés apparaissent.</span>
          <button type="button" class="cursor-pointer font-bold text-green-700 underline underline-offset-2" :disabled="teamSwitch.switching.value" @click="teamSwitch.switchTo(null)">Revenir à mon espace</button>
        </p>
        <LayoutGuidePageHint />
        <slot />
      </div>
      </div>
    </main>

    <LayoutSpaceSwitchOverlay />
    <LayoutSpaceNotice />
    <LayoutMobileTabBar :items="mobileTabs" @select="drawerOpen = !drawerOpen" />

    <ProRetraitModal />
    <ProRechargeModal />
    <ProPromoModal />
    <ProArtisanReqModal />
    <ProPayInterventionModal />
  </div>
</template>
