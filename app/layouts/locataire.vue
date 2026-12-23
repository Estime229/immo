<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowLeft, CircleUserRound, House, KeyRound, ListChecks, MessageSquare, Search } from '@lucide/vue'
import type { MobileTab, NavIconName } from '~/utils/mobileNav'
import { navKeyForPath } from '~/utils/proNav'
import { groupBadge, TENANT_GROUPS, tenantGroupOf, type TenantGroup } from '~/utils/tenantNav'

const route = useRoute()
const { leases, activeLeaseId, activeLease, ensureLoaded, selectLease: selectTenantLease } = useTenantLeases()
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
/** Un signalement ou un séjour ouvert (`/locataire/signalements/:id`) reste rattaché à sa rubrique. */
const currentKey = computed(() => navKeyForPath(NAV_ITEMS, route.path, '/locataire', 'dash'))
/** Page d'un seul élément : son propre titre, et son propre lien de retour vers la liste. */
const ITEM_TITLES: Record<string, string> = { signalements: 'Signalement', reservations: 'Séjour', visites: 'Visite', candidatures: 'Candidature', demandes: 'Demande' }
const itemTitle = computed(() => ITEM_TITLES[/^\/locataire\/([^/]+)\/[^/]+$/.exec(route.path)?.[1] ?? ''] ?? '')
const pageTitle = computed(() => currentKey.value === 'dash' ? (firstName.value ? `Bonjour ${firstName.value}` : 'Bonjour') : itemTitle.value ? itemTitle.value : PAGE_TITLES[currentKey.value] ?? '')
/** Titre d'onglet (Lot 56) : l'intitulé de la page, sinon celui de l'espace. */
useHead({ title: computed(() => (currentKey.value === 'dash' ? 'Accueil' : pageTitle.value) || 'Espace locataire') })
/** Groupe de la page courante (menu à 5 entrées) et lien d'entrée de chaque groupe : sa première rubrique. */
const currentGroup = computed(() => tenantGroupOf(currentKey.value))
const itemByKey = (key: string) => NAV_ITEMS.find(n => n.key === key)!
const groupTo = (g: (typeof TENANT_GROUPS)[number]) => itemByKey(g.items[0]!.key).to
const countOfKey = (key: string) => navCount({ key })
const showLeaseSwitcher = computed(() => (currentKey.value === 'bail' || currentKey.value === 'edl') && leases.value.length > 1)

const GROUP_ICON: Record<TenantGroup['key'], Component> = {
  accueil: House,
  location: KeyRound,
  demarches: ListChecks,
  messages: MessageSquare,
  compte: CircleUserRound
}
/** Rubriques d'un groupe ; les pages de détail d'une démarche ont à la place un lien de retour. */
const tabsOf = (g: TenantGroup) => g.items.filter(i => !i.detail).map(i => ({ key: i.key, label: i.label, to: itemByKey(i.key).to, active: currentKey.value === i.key, badge: countOfKey(i.key) }))
/** Sous-menu de la barre latérale : aucun pour un groupe d'une seule page. */
const childrenOf = (g: TenantGroup) => { const tabs = tabsOf(g); return tabs.length > 1 ? tabs : [] }
const sidebarItems = computed(() => TENANT_GROUPS.map(g => ({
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
const isDetailPage = computed(() => !itemTitle.value && !!currentGroup.value?.items.find(i => i.key === currentKey.value)?.detail)

const leaseMenuOpen = ref(false)

function pickLease(id: string) {
  selectTenantLease(id)
  leaseMenuOpen.value = false
}

/** `unit`/`property` sont réellement `null` sur au moins un bail réel (Lot 37 — signalé par l'utilisateur, `im-ee`) — jamais supposés présents. */
function leaseLabel(l: { unit: { name: string } | null; property: { name: string } | null }) {
  return [l.unit?.name, l.property?.name].filter(Boolean).join(' — ') || 'Logement'
}

/**
 * Barre d'onglets mobile : les cinq mêmes pages que sur grand écran, sans tiroir « Menu ». Libellés
 * d'un mot (texte à 12 px) : « Mes démarches » serait coupé à 360 px.
 */
const MOBILE_LOOK: Record<TenantGroup['key'], { label: string; icon: NavIconName }> = {
  accueil: { label: 'Accueil', icon: 'grid' },
  location: { label: 'Location', icon: 'key' },
  demarches: { label: 'Démarches', icon: 'list' },
  messages: { label: 'Messages', icon: 'message' },
  compte: { label: 'Compte', icon: 'user' }
}
const mobileTabs = computed<MobileTab[]>(() => sidebarItems.value.map(i => ({ key: i.key, to: i.to, active: i.active, badge: i.badge || undefined, ...MOBILE_LOOK[i.key] })))
</script>

<template>
  <!--
    Les cinq mêmes pages partout : barre latérale sur grand écran, barre d'onglets du bas sous lg.
    --inbox-offset : hauteur occupée au-dessus et au-dessous de la messagerie (barre de titre, marges).
  -->
  <div class="min-h-screen bg-[var(--surface-page)] [--inbox-offset:164px]">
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
        <NuxtLink to="/recherche" class="flex items-center justify-center gap-2 rounded-pill border border-[var(--border-default)] bg-white px-4 py-3 text-[15px] font-bold text-sand-900 transition-colors hover:border-green-600">
          <Search class="h-4 w-4" :stroke-width="2.2" aria-hidden="true" />
          Chercher un logement
        </NuxtLink>
      </template>
    </LayoutSpaceSidebar>

    <main class="min-w-0 lg:pl-[264px]">
      <LayoutAppDownloadBanner />
      <header class="sticky top-0 z-20 flex h-[70px] items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[rgba(250,248,244,.9)] px-4 backdrop-blur-[12px] sm:px-8 lg:h-[76px]">
        <!-- Sur téléphone, le choix du bail prend la place du titre : les deux ne tiennent pas avec « Compte ». -->
        <div class="flex min-w-0 items-center gap-3" :class="showLeaseSwitcher ? 'max-sm:sr-only' : ''">
          <h1 class="m-0 line-clamp-2 font-display text-[19px] font-bold leading-[1.15] tracking-[-.025em] sm:text-[22px] lg:text-[28px] lg:font-extrabold lg:tracking-[-.03em]">{{ pageTitle }}</h1>
        </div>
        <div class="flex items-center gap-2 sm:flex-none sm:gap-3.5" :class="showLeaseSwitcher ? 'min-w-0 flex-1' : 'flex-none'">
          <div v-if="showLeaseSwitcher" class="relative mr-auto min-w-0 sm:mr-0">
            <button
              type="button"
              class="flex h-11 max-w-full items-center gap-2.5 rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[15px] font-bold text-sand-900 sm:max-w-none"
              @click="leaseMenuOpen = !leaseMenuOpen"
            >
              <span class="h-2 w-2 flex-none rounded-pill bg-green-600" />
              <span class="truncate">{{ activeLease ? leaseLabel(activeLease) : '' }}</span>
              <span class="text-[13px] text-[var(--text-faint)]">▾</span>
            </button>
            <div
              v-if="leaseMenuOpen"
              class="absolute left-0 top-12 z-40 w-[280px] sm:left-auto sm:right-0 animate-[im-rise_.2s_ease_both] rounded-xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-panel"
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
          <LayoutAccountMenu :name="displayName || 'Locataire'" color="var(--color-green-700)" space-toggle>
            <template #top><LayoutSpaceToggle current="locataire" /></template>
          </LayoutAccountMenu>
        </div>
      </header>

      <div class="lg:max-w-[1720px] lg:px-8">
      <!-- Sur grand écran, ces rubriques sont dans la barre latérale. -->
      <LayoutSubTabs v-if="currentGroup && subTabs.length > 1" class="lg:hidden" :items="subTabs" :label="currentGroup.label" />

      <div class="w-full px-4 pb-[calc(var(--mobile-tabbar-space)+1.5rem)] pt-7 sm:px-8 lg:px-0 lg:pb-[60px]">
        <NuxtLink v-if="isDetailPage" to="/locataire/demarches" class="-mt-3 mb-2 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700">
          <ArrowLeft class="h-4 w-4" :stroke-width="2" aria-hidden="true" />Mes démarches
        </NuxtLink>
        <LayoutGuidePageHint />
        <slot />
      </div>
      </div>
    </main>

    <LayoutSpaceNotice />
    <LayoutMobileTabBar :items="mobileTabs" />

    <TenantPaymentModal />
    <TenantAlimenterModal />
    <TenantPreavisModal />
    <TenantSignLeaseModal />
    <TenantReportModal />
  </div>
</template>
