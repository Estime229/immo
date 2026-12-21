<script setup lang="ts">
import type { Component } from 'vue'
import { CircleUserRound, ClipboardList, Heart, House, MessageSquare, Search } from '@lucide/vue'
import type { MobileTab } from '~/utils/mobileNav'
import { groupBadge, TENANT_GROUPS, tenantGroupOf, type TenantGroup } from '~/utils/tenantNav'

const route = useRoute()
const { leases, state: leasesState, activeLeaseId, activeLease, ensureLoaded, selectLease: selectTenantLease } = useTenantLeases()
onMounted(ensureLoaded)

const currentUser = useAuthUser()
const displayName = computed(() => {
  const u = currentUser.value
  if (!u) return ''
  return `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email
})
const firstName = computed(() => currentUser.value?.first_name?.trim() || displayName.value)
/** Même règle que l'API : `is_verified` (voir utils/kycStatus.ts) — `kyc_status` repasse à `pending` à chaque modification du profil. */
const { canAct: identityVerified } = useVerification()
const verifiedLabel = computed(() => (identityVerified.value ? 'Locataire vérifié' : 'Locataire · non vérifié'))

/** Rôles du compte, pour l'interrupteur `Locataire | Propriétaire` et le menu « Compte » : lus une fois, sans bloquer l'affichage. */
const accountRoles = useAccountRoles()
onMounted(() => { void accountRoles.load() })

const PAGE_TITLES: Record<string, string> = {
  dash: 'Bonjour',
  demandes: 'Mes demandes de logement',
  visites: 'Mes visites',
  candidatures: 'Mes candidatures',
  demarches: 'Mes démarches',
  // `/favoris` s'affiche dans ce layout pour un locataire connecté (voir pages/favoris.vue).
  favoris: 'Mes favoris',
  reservations: 'Mes séjours',
  bail: 'Ma location',
  edl: 'État des lieux',
  wallet: 'Mon portefeuille',
  signalements: 'Signalements',
  messages: 'Messages',
  profil: 'Profil',
  guide: 'Aide'
}

/* Messages non lus (Lot 55) : sondé toutes les 60 s, remis à jour dès qu'une conversation est lue. */
const unread = useUnreadMessages()
let stopUnread: (() => void) | null = null
onMounted(() => { stopUnread = unread.startPolling() })
onBeforeUnmount(() => stopUnread?.())

/**
 * Réservations, Bail, État des lieux, Wallet, Signalements, Candidatures : mêmes badges que côté
 * Pro (les composables `useLandlordXBadge` ne font qu'appeler `/notifications` pour l'utilisateur
 * courant, quel que soit son rôle — voir useLandlordNotificationBadge), plus le badge Candidatures
 * propre au locataire (statut de ses propres candidatures, absent côté Pro — voir useCandidaturesBadge).
 */
const notifBadges: Record<string, ReturnType<typeof useLandlordNotificationBadge>> = {
  reservations: useLandlordReservationsBadge(),
  bail: useLandlordBauxBadge(),
  edl: useLandlordEdlBadge(),
  wallet: useWalletBadge(),
  signalements: useLandlordSignalementsBadge(),
  candidatures: useCandidaturesBadge()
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
const currentKey = computed(() => NAV_ITEMS.find(n => n.to === route.path)?.key ?? 'dash')
const pageTitle = computed(() => currentKey.value === 'dash' ? (firstName.value ? `Bonjour ${firstName.value}` : 'Bonjour') : PAGE_TITLES[currentKey.value] ?? '')
/** Titre d'onglet (Lot 56) : l'intitulé de la page, sinon celui de l'espace. */
useHead({ title: computed(() => (currentKey.value === 'dash' ? 'Tableau de bord' : pageTitle.value) || 'Espace locataire') })
/** Groupe de la page courante (menu à 5 entrées) et lien d'entrée de chaque groupe : sa première rubrique. */
const currentGroup = computed(() => tenantGroupOf(currentKey.value))
const itemByKey = (key: string) => NAV_ITEMS.find(n => n.key === key)!
const groupTo = (g: (typeof TENANT_GROUPS)[number]) => itemByKey(g.items[0]!.key).to
const countOfKey = (key: string) => navCount({ key })
const showLeaseSwitcher = computed(() => (currentKey.value === 'bail' || currentKey.value === 'edl') && leases.value.length > 1)

/** Barre latérale (grand écran), à l'image de l'espace propriétaire : une entrée par page, chacune avec sa tuile pastel. */
const GROUP_LOOK: Record<TenantGroup['key'], { icon: Component; tone: string }> = {
  logement: { icon: House, tone: 'bg-tile-green text-tile-green-ink' },
  sejours: { icon: ClipboardList, tone: 'bg-tile-clay text-tile-clay-ink' },
  favoris: { icon: Heart, tone: 'bg-tile-rose text-tile-rose-ink' },
  messages: { icon: MessageSquare, tone: 'bg-tile-sky text-tile-sky-ink' },
  compte: { icon: CircleUserRound, tone: 'bg-tile-sand text-tile-sand-ink' }
}
const sidebarItems = computed(() => TENANT_GROUPS.map(g => ({
  key: g.key,
  label: g.label,
  to: groupTo(g),
  ...GROUP_LOOK[g.key],
  badge: groupBadge(g, countOfKey),
  active: currentGroup.value?.key === g.key
})))

const leaseMenuOpen = ref(false)
const drawerOpen = ref(false)

function pickLease(id: string) {
  selectTenantLease(id)
  leaseMenuOpen.value = false
}

/** `unit`/`property` sont réellement `null` sur au moins un bail réel (Lot 37 — signalé par l'utilisateur, `im-ee`) — jamais supposés présents. */
function leaseLabel(l: { unit: { name: string } | null; property: { name: string } | null }) {
  return [l.unit?.name, l.property?.name].filter(Boolean).join(' — ') || 'Logement'
}

watch(() => route.path, () => { drawerOpen.value = false })

/**
 * Barre d'onglets mobile : les quatre rubriques du quotidien, et « Menu » pour
 * tout le reste (le tiroir complet) — il s'allume quand la page courante n'est
 * pas l'un des quatre raccourcis, pour qu'un onglet indique toujours où l'on est.
 */
const MOBILE_SHORTCUTS = [
  { key: 'dash', label: 'Accueil', icon: 'grid' },
  // Libellés courts (texte à 12 px) : « Ma location » et « Portefeuille » étaient coupés à 360 px. Mots du lexique : location, solde.
  { key: 'bail', label: 'Location', icon: 'key' },
  { key: 'wallet', label: 'Solde', icon: 'wallet' },
  { key: 'messages', label: 'Messages', icon: 'message' }
] as const
/**
 * Sans aucun bail, « Location » menait à une page vide : l'onglet devient « Démarches » (visites,
 * candidatures, séjours). Tant que les baux ne sont pas chargés, on garde « Location ».
 */
const DEMARCHES_SHORTCUT = { key: 'demarches', label: 'Démarches', icon: 'list' } as const
const noLease = computed(() => leasesState.value === 'empty' || (leasesState.value === 'success' && !leases.value.length))
const mobileTabs = computed<MobileTab[]>(() => {
  const shortcuts = MOBILE_SHORTCUTS.map(t => (t.key === 'bail' && noLease.value ? DEMARCHES_SHORTCUT : t))
  const tabs: MobileTab[] = shortcuts.map(t => ({ ...t, to: NAV_ITEMS.find(n => n.key === t.key)!.to, active: !drawerOpen.value && currentKey.value === t.key, badge: navCount(t) || undefined }))
  tabs.push({ key: 'menu', label: 'Menu', icon: 'menu', active: drawerOpen.value || !tabs.some(t => t.active) })
  return tabs
})
</script>

<template>
  <!--
    Grand écran : tableau de bord à l'image de l'espace propriétaire (barre latérale façon Veep, barre de titre,
    rubriques en onglets soulignés). Sous lg, rien ne change : en-tête compact, barre d'onglets du bas
    et tiroir « Menu ».
    --inbox-offset : hauteur occupée au-dessus et au-dessous de la messagerie (barre de titre, marges).
  -->
  <div class="min-h-screen bg-[var(--surface-page)] [--inbox-offset:164px]">
    <div v-if="drawerOpen" class="fixed inset-0 z-40 bg-black/50 lg:hidden" @click="drawerOpen = false" />

    <aside
      class="fixed inset-y-0 left-0 z-50 h-screen w-[264px] border-r border-[var(--border-subtle)] bg-white transition-transform duration-200 lg:hidden"
      :class="drawerOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <!-- Défilement interne sur ce div, séparé de l'<aside> sticky : un `position: sticky`
      qui défile son propre overflow ne se repeint pas (bug de rendu Chromium/WebKit
      constaté en direct — le scrollTop change mais rien ne bouge à l'écran tant qu'un
      autre reflow n'intervient pas). Les deux rôles doivent être sur des éléments différents. -->
      <div class="flex h-full flex-col gap-2 overflow-y-auto p-4">
      <NuxtLink to="/" class="flex items-center gap-2.5 px-2 pb-3.5 pt-1">
        <img src="/images/logo.png" alt="Ekaaro" class="h-[30px] w-[30px] rounded-sm" width="30" height="30">
        <span class="font-display text-xl font-extrabold tracking-[-.025em] text-green-900">ekaaro</span>
      </NuxtLink>
      <!-- En tête du menu mobile, comme en haut de la barre latérale sur grand écran. -->
      <LayoutSpaceToggle current="locataire" class="mb-2" />

      <div class="mb-1.5 flex items-center gap-2.5 rounded-lg bg-[var(--surface-page)] p-3">
        <CoreAvatar :name="displayName || 'Locataire'" :avatar-url="currentUser?.avatar_url" :size="42" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[15px] font-bold">{{ displayName }}</p>
          <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ verifiedLabel }}</p>
        </div>
      </div>
      <LayoutVerificationCard space="locataire" />

      <template v-for="g in TENANT_GROUPS" :key="g.key">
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
      space="locataire"
      :name="displayName || 'Locataire'"
      :subtitle="verifiedLabel"
      :avatar-url="currentUser?.avatar_url"
      :items="sidebarItems"
      label="Espace locataire"
    >
      <template #top>
        <LayoutSpaceToggle current="locataire" />
      </template>
      <template #actions>
        <NuxtLink to="/recherche" class="flex items-center justify-center gap-2 rounded-pill bg-green-700 px-4 py-3 text-[15px] font-bold text-white shadow-cta transition-colors hover:bg-green-800">
          <Search class="h-4 w-4" :stroke-width="2.2" aria-hidden="true" />
          Chercher un logement
        </NuxtLink>
      </template>
    </LayoutSpaceSidebar>

    <main class="min-w-0 lg:pl-[264px]">
      <LayoutAppDownloadBanner />
      <header class="sticky top-0 z-20 flex h-[70px] items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[rgba(250,248,244,.9)] px-4 backdrop-blur-[12px] sm:px-8 lg:h-[76px]">
        <div class="flex min-w-0 items-center gap-3">
          <h1 class="m-0 line-clamp-2 font-display text-[19px] font-bold leading-[1.15] tracking-[-.025em] sm:text-[22px] lg:text-[28px] lg:font-extrabold lg:tracking-[-.03em]">{{ pageTitle }}</h1>
        </div>
        <div class="flex flex-none items-center gap-3.5">
          <div v-if="showLeaseSwitcher" class="relative">
            <button
              type="button"
              class="flex h-10 max-w-[46vw] items-center gap-2.5 rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[15px] font-bold text-sand-900 sm:max-w-none"
              @click="leaseMenuOpen = !leaseMenuOpen"
            >
              <span class="h-2 w-2 flex-none rounded-pill bg-green-600" />
              <span class="truncate">{{ activeLease ? leaseLabel(activeLease) : '' }}</span>
              <span class="text-[13px] text-[var(--text-faint)]">▾</span>
            </button>
            <div
              v-if="leaseMenuOpen"
              class="absolute right-0 top-12 z-40 w-[280px] animate-[im-rise_.2s_ease_both] rounded-xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-panel"
            >
              <p class="mb-2 mt-1.5 px-2.5 text-[13px] font-black uppercase tracking-[.06em] text-[var(--text-faint)]">Changer de logement</p>
              <button
                v-for="l in leases"
                :key="l.id"
                type="button"
                class="flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2.5 text-left"
                :class="l.id === activeLeaseId ? 'bg-green-50' : 'bg-white'"
                @click="pickLease(l.id)"
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[15px] font-bold">{{ leaseLabel(l) }}</span>
                </span>
                <span v-if="l.id === activeLeaseId" class="text-[14px] font-black text-green-600">✓</span>
              </button>
            </div>
          </div>
          <LayoutNotificationBell />
          <LayoutAccountMenu :name="displayName || 'Locataire'" color="var(--color-green-700)" space-toggle />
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

    <LayoutSpaceNotice />
    <LayoutMobileTabBar :items="mobileTabs" @select="drawerOpen = !drawerOpen" />

    <TenantPaymentModal />
    <TenantAlimenterModal />
    <TenantPreavisModal />
    <TenantSignLeaseModal />
    <TenantReportModal />
  </div>
</template>
