<script setup lang="ts">
import { ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, CircleQuestionMark, Globe, Heart, House, LayoutDashboard, ListChecks, Mail, MessageSquare, Search, UserRound, Wrench, X } from '@lucide/vue'
import type { UserRole } from '~/types/auth'
import { roleHomePath } from '~/utils/roleRoutes'
import { accountLinks, canPublish, type AccountLinkKey } from '~/utils/accountMenu'
import { spaceName } from '~/utils/spaceSwitch'
import { draftFromQuery, summarizeSearch } from '~/utils/searchPill'
import { displayName as cityDisplayName } from '~/utils/displayName'

const route = useRoute()
const favorites = usePropertyFavorites()
onMounted(favorites.ensureLoaded)
const favoriteCount = computed(() => favorites.ids.value.property_ids.length + favorites.ids.value.unit_ids.length)
const auth = useAuthApi()
const spacePath = computed(() => (auth.user.value ? roleHomePath(auth.user.value.role) : '/'))
/** « Aide » : la page Aide de l'espace (WhatsApp, fiches courtes, lien vers la FAQ) ; visiteur et admin : la FAQ. */
const helpPath = computed(() => (['/locataire', '/pro', '/artisan'].includes(spacePath.value) ? `${spacePath.value}/guide` : '/faq'))

/* Bloc « activité » du menu (Favoris, Séjours, Messages, Profil…) : propre au rôle actif, voir utils/accountMenu.ts. */
const ACCOUNT_ICONS: Record<AccountLinkKey, typeof Heart> = { favoris: Heart, demarches: ListChecks, reservations: CalendarDays, missions: Wrench, messages: MessageSquare, profil: UserRound }
const activityLinks = computed(() => (auth.user.value ? accountLinks(auth.user.value.role) : []))
const unread = useUnreadMessages()
/** Pastille sur le bouton du menu fermé : un message non lu se voit sans l'ouvrir. */
const hasUnread = computed(() => !!auth.user.value && !!unread.label.value)
/**
 * « Mettre un bien en location » : proposé aux visiteurs et aux comptes qui ne peuvent pas encore
 * publier ; un propriétaire retrouve son espace. Visiteur : la page /louer (inscription
 * `?role=bailleur`). Compte connecté seulement locataire : la fenêtre qui annonce les étapes puis
 * ajoute le rôle (useBecomeLandlord), comme sur /louer et l'interrupteur des espaces.
 */
const isPublisher = computed(() => canPublish(auth.user.value?.role))
const showPublishPromo = computed(() => !isPublisher.value && !otherRoles.value.some(r => canPublish(r)) && auth.user.value?.role !== 'admin' && auth.user.value?.role !== 'artisan')
const { open: openBecomeLandlord } = useBecomeLandlord()
function offerLandlordSpace() {
  closeMenu(false)
  openBecomeLandlord()
}

const displayName = computed(() => {
  const u = auth.user.value
  if (!u) return 'Invité'
  return [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email
})

/**
 * Comptes multiples (ex. locataire + propriétaire) — GET /auth/roles n'est interrogé qu'à
 * l'ouverture du menu, dans l'état partagé avec les espaces (useAccountRoles). Sans la liste,
 * le lien vers l'espace actif reste utilisable seul.
 */
const { roles, load: loadRoles } = useAccountRoles()
const otherRoles = computed(() => (roles.value ?? []).filter(r => r !== auth.user.value?.role))
const switchingRole = ref(false)

function ensureRoles() {
  if (!auth.user.value) return
  unread.refresh()
  void loadRoles()
}

async function pickRole(role: UserRole) {
  if (switchingRole.value) return
  switchingRole.value = true
  try {
    await auth.switchRole(role)
    closeMenu()
    navigateTo(roleHomePath(role))
  } catch {
    // Le rôle actif reste inchangé si le switch échoue côté API.
  } finally {
    switchingRole.value = false
  }
}

async function handleLogout() {
  // La déconnexion efface aussi la liste des rôles (resetUserState, clé `authRoles`).
  await auth.logout()
  closeMenu()
  navigateTo('/')
}

const langOpen = ref(false)

/**
 * « Langue et devise » (Lot 56) : le choix d'une langue ou d'une devise ne
 * changeait rien, aucune page n'étant traduite ni convertie. La fenêtre dit
 * maintenant ce qui existe (français, prix en FCFA) et donne les équivalents
 * indicatifs publiés par l'API (GET /currencies/active).
 */
const pub = usePublicApi()
const rates = ref<{ currency_code: string; rate_to_cfa: string }[]>([])
async function openLang() {
  langOpen.value = true
  closeMenu(false)
  if (rates.value.length) return
  try {
    rates.value = (await pub.get<{ currency_code: string; rate_to_cfa: string }[]>('/currencies/active')).filter(r => r.currency_code !== 'XOF')
  } catch {
    rates.value = []
  }
}
function rateLine(r: { currency_code: string; rate_to_cfa: string }) {
  const symbol = r.currency_code === 'EUR' ? '€' : r.currency_code === 'USD' ? '$' : r.currency_code
  return `1 ${symbol} ≈ ${Number(r.rate_to_cfa).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} FCFA`
}
/**
 * « Se connecter » ouvre la fenêtre de connexion : on reste sur la page en cours (l'île affiche
 * ensuite le nom de l'espace, « Espace locataire »…). Un nouveau propriétaire ou artisan, lui, rejoint son espace.
 */
const { openAuth } = useAuthModal()
const NuxtLink = resolveComponent('NuxtLink')
function login() {
  closeMenu(false)
  accountOpen.value = false
  openAuth()
}

/*
 * Île de navigation (décembre 2026) : pour se démarquer de Veep, l'en-tête n'est plus une barre
 * pleine largeur mais une pilule vert forêt qui flotte au-dessus de la page. Elle porte toujours la
 * recherche (l'accueil n'en a pas dans son héros) et change selon le moment :
 * - en haut de page, à partir de 1280 px, les rubriques (Explorer, Mettre en location, Aide) suivent la
 *   recherche, et le bouton d'action a son texte ;
 * - au défilement, elle se resserre : les rubriques et le texte du bouton s'effacent, la flèche reste ;
 * - le menu s'ouvre en panneau, déplié depuis la pilule (les rubriques y sont toujours).
 * Un seul bouton d'action : se connecter, ou rejoindre son espace.
 */
const scrolled = ref(false)
function onScroll() {
  scrolled.value = window.scrollY > 24
}
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

const isActive = (path: string) => route.path === path || route.path.startsWith(`${path}/`)
const islandLinkClass = (path: string) => [
  'rounded-pill px-3.5 py-2 text-[15px] font-semibold transition-colors duration-[var(--duration-base)]',
  isActive(path) ? 'bg-white/10 text-white' : 'text-white/70 hover:text-white'
]

/** Le bouton dit où il mène : « Espace locataire », « Espace propriétaire », « Espace artisan », « Administration ». */
const ctaLabel = computed(() => (auth.user.value ? spaceName(auth.user.value.role) : 'Se connecter'))

/* ---- Menu (grand écran) : panneau déplié depuis l'île ---- */
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement | null>(null)
const menuClose = ref<HTMLButtonElement | null>(null)
const panelLinks = computed(() => [
  { to: '/', label: 'Accueil' },
  { to: '/recherche', label: 'Explorer' },
  ...(isPublisher.value ? [] : [{ to: '/louer', label: 'Mettre en location' }]),
  { to: helpPath.value, label: 'Aide' },
  { to: '/contact', label: 'Nous contacter' }
])

function openMenu() {
  menuOpen.value = true
  ensureRoles()
  nextTick(() => menuClose.value?.focus())
}
/** Le focus revient sur le bouton du menu, sauf quand une autre fenêtre prend la suite (langue et devise). */
function closeMenu(restoreFocus = true) {
  if (!menuOpen.value) return
  menuOpen.value = false
  if (restoreFocus) nextTick(() => menuButton.value?.focus())
}

/*
 * Sous lg, l'île garde la même forme, réduite : le logo, la recherche (un résumé qui ouvre la feuille
 * de recherche) et l'avatar, qui ouvre une feuille « compte » limitée à ce que la barre d'onglets du
 * bas n'offre pas : langue, aide, contact, changement d'espace, déconnexion.
 */
const searchOpen = ref(false)
const accountOpen = ref(false)
/** Ville du résumé en casse lisible (« ABOMEY-CALAVI » → « Abomey-Calavi ») ; l'URL garde le nom brut. */
const searchSummary = computed(() => {
  if (route.path !== '/recherche') return summarizeSearch(null)
  const draft = draftFromQuery(route.query)
  return summarizeSearch({ ...draft, city: cityDisplayName(draft.city) })
})

function openAccount() {
  accountOpen.value = true
  ensureRoles()
}

watch(() => route.fullPath, () => {
  searchOpen.value = false
  accountOpen.value = false
  menuOpen.value = false
})
</script>

<template>
  <header class="pointer-events-none sticky top-0 z-40 px-3 pt-3">
    <!-- Grand écran : l'île complète (liseré clair : elle reste visible au-dessus des sections sombres) -->
    <div class="pointer-events-auto mx-auto hidden h-[62px] w-fit max-w-full items-center rounded-pill bg-green-950 py-2 pl-5 pr-2 text-white shadow-island ring-1 ring-white/10 lg:flex">
      <NuxtLink to="/" class="flex flex-none items-center gap-2.5 rounded-pill" aria-label="Ekaaro, accueil">
        <img src="/images/logo.png" alt="" class="h-9 w-9 rounded-[10px] ring-1 ring-white/15" width="36" height="36">
        <span class="font-display text-[23px] font-extrabold tracking-[-.03em]">ekaaro</span>
      </NuxtLink>

      <div class="ml-4 w-[clamp(300px,34vw,440px)] flex-none">
        <LayoutSearchPill />
      </div>

      <!-- Rubriques : en haut de page, à partir de 1280 px (en dessous, l'île serait trop large) ; toujours dans le menu. -->
      <div class="hidden xl:flex">
        <LayoutIslandSlot :show="!scrolled">
          <nav class="ml-2 flex items-center py-1" aria-label="Navigation principale">
            <NuxtLink to="/recherche" :class="islandLinkClass('/recherche')">Explorer</NuxtLink>
            <NuxtLink v-if="!isPublisher" to="/louer" :class="islandLinkClass('/louer')">Mettre en location</NuxtLink>
            <NuxtLink :to="helpPath" :class="islandLinkClass(helpPath)">Aide</NuxtLink>
          </nav>
        </LayoutIslandSlot>
      </div>

      <!-- Le seul bouton d'action : son texte s'efface au défilement, la flèche reste. -->
      <component
        :is="auth.user.value ? NuxtLink : 'button'"
        v-bind="auth.user.value ? { to: spacePath } : { type: 'button', onClick: login }"
        :aria-label="ctaLabel"
        class="ml-3 flex h-[46px] flex-none cursor-pointer items-center rounded-pill bg-clay-100 p-1.5 text-green-950 transition-colors duration-[var(--duration-base)] hover:bg-[#f9e6c4]"
      >
        <LayoutIslandSlot :show="!scrolled">
          <span class="pl-3 pr-3 text-[15px] font-bold">{{ ctaLabel }}</span>
        </LayoutIslandSlot>
        <span class="grid h-[34px] w-[34px] place-items-center rounded-pill bg-clay-500 text-white" aria-hidden="true">
          <ArrowUpRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
        </span>
      </component>

      <!-- Menu complet (rubriques, favoris, messages, langue, contact, changement d'espace…) -->
      <button
        ref="menuButton"
        type="button"
        class="relative ml-1.5 flex h-[46px] flex-none items-center gap-2.5 rounded-pill bg-white/10 pl-3.5 pr-1.5 transition-colors duration-[var(--duration-base)] hover:bg-white/15"
        :aria-expanded="menuOpen"
        aria-haspopup="dialog"
        aria-label="Menu"
        @click="menuOpen ? closeMenu() : openMenu()"
      >
        <span class="flex flex-col gap-[3px]" aria-hidden="true">
          <span class="h-0.5 w-[15px] rounded-sm bg-white" />
          <span class="h-0.5 w-[15px] rounded-sm bg-white" />
          <span class="h-0.5 w-[15px] rounded-sm bg-white" />
        </span>
        <CoreAvatar v-if="auth.user.value" :name="displayName" :avatar-url="auth.user.value.avatar_url" :size="34" color="var(--color-green-700)" />
        <span v-else class="grid h-[34px] w-[34px] place-items-center rounded-pill bg-green-700 text-white"><UserRound class="h-[18px] w-[18px]" :stroke-width="2" /></span>
        <span v-if="hasUnread" class="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-pill border-2 border-green-950 bg-clay-500" aria-label="Messages non lus" />
      </button>
    </div>

    <!-- Mobile : la même île, réduite (logo, recherche, compte). La navigation est dans la barre d'onglets du bas. -->
    <div class="pointer-events-auto mx-auto flex h-[60px] w-full max-w-[28rem] items-center gap-1.5 rounded-pill bg-green-950 p-1.5 text-white shadow-island ring-1 ring-white/10 lg:hidden">
      <NuxtLink to="/" class="grid h-12 w-11 flex-none place-items-center rounded-pill" aria-label="Ekaaro, accueil">
        <img src="/images/logo.png" alt="" class="h-9 w-9 rounded-[10px] ring-1 ring-white/15" width="36" height="36">
      </NuxtLink>
      <button
        type="button"
        class="flex h-full min-w-0 flex-1 items-center gap-3 rounded-pill bg-white pl-3.5 pr-2 text-left transition-transform duration-[var(--duration-fast)] active:scale-[.98]"
        :aria-expanded="searchOpen"
        @click="searchOpen = true"
      >
        <Search class="h-5 w-5 flex-none text-green-700" :stroke-width="2.2" aria-hidden="true" />
        <span class="min-w-0">
          <span class="block truncate text-[15px] font-extrabold leading-tight text-[var(--text-primary)]">{{ searchSummary.title }}</span>
          <span class="mt-0.5 block truncate text-[12.5px] leading-tight text-[var(--text-muted)]">{{ searchSummary.subtitle }}</span>
        </span>
      </button>
      <button
        type="button"
        class="relative flex-none rounded-pill transition-transform duration-[var(--duration-fast)] active:scale-95"
        :aria-expanded="accountOpen"
        aria-label="Mon compte"
        @click="openAccount"
      >
        <CoreAvatar v-if="auth.user.value" :name="displayName" :avatar-url="auth.user.value.avatar_url" :size="46" color="var(--color-green-700)" />
        <span v-else class="grid h-[46px] w-[46px] place-items-center rounded-pill bg-white/10 text-white"><UserRound class="h-[22px] w-[22px]" :stroke-width="1.9" /></span>
      </button>
    </div>

    <!-- Menu (grand écran) : l'île s'ouvre en panneau -->
    <template v-if="menuOpen">
      <div class="pointer-events-auto fixed inset-0 z-[44] animate-[im-veil_.25s_ease_both] bg-green-950/25 backdrop-blur-[3px]" aria-hidden="true" @click="closeMenu()" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        class="pointer-events-auto absolute left-1/2 top-3 z-[45] w-[min(940px,calc(100vw-32px))] -translate-x-1/2 animate-[im-island-open_.5s_var(--ease-standard)_both] rounded-[30px] bg-green-950 p-2 text-white shadow-island motion-reduce:animate-none"
        @keydown.esc="closeMenu()"
      >
        <div class="animate-[im-fade_.35s_ease_.14s_both] motion-reduce:animate-none">
          <div class="flex h-[46px] items-center justify-between pl-3">
            <NuxtLink to="/" class="flex items-center gap-2.5" @click="closeMenu(false)">
              <img src="/images/logo.png" alt="" class="h-9 w-9 rounded-[10px] ring-1 ring-white/15" width="36" height="36">
              <span class="font-display text-[23px] font-extrabold tracking-[-.03em]">ekaaro</span>
            </NuxtLink>
            <button ref="menuClose" type="button" class="grid h-[46px] w-[46px] place-items-center rounded-pill bg-white/10 transition-colors hover:bg-white/15" aria-label="Fermer le menu" @click="closeMenu()">
              <X class="h-5 w-5" :stroke-width="2" />
            </button>
          </div>

          <div class="grid grid-cols-[1.05fr_1fr] gap-4 px-3 pb-3 pt-6">
            <!-- Rubriques, en grand -->
            <nav class="flex flex-col justify-center" aria-label="Rubriques">
              <NuxtLink
                v-for="l in panelLinks"
                :key="l.to"
                :to="l.to"
                class="flex items-center gap-4 py-0.5 font-display text-[42px] font-extrabold leading-[1.15] tracking-[-.04em] transition-colors duration-[var(--duration-base)]"
                :class="isActive(l.to) ? 'text-white' : 'text-white/60 hover:text-white'"
                @click="closeMenu(false)"
              >
                {{ l.label }}
                <span v-if="isActive(l.to)" class="h-2.5 w-2.5 rounded-pill bg-clay-500" aria-hidden="true" />
              </NuxtLink>
            </nav>

            <!-- Compte -->
            <div class="rounded-[24px] bg-white/[.07] p-2">
              <template v-if="auth.user.value">
                <div class="flex items-center gap-3 px-3 py-2.5">
                  <CoreAvatar :name="displayName" :avatar-url="auth.user.value.avatar_url" :size="42" color="var(--color-green-700)" />
                  <div class="min-w-0">
                    <p class="m-0 truncate text-[15px] font-bold">{{ displayName }}</p>
                    <p class="mb-0 mt-0.5 truncate text-[13px] text-white/55">{{ auth.user.value.email }}</p>
                  </div>
                </div>
                <p v-if="auth.user.value.status === 'restricted'" class="mx-3 mb-2 mt-0 rounded-xl bg-white/10 px-3 py-2 text-[13px] font-semibold text-clay-100">
                  Compte restreint — contactez le support si besoin.
                </p>
                <NuxtLink :to="spacePath" class="mb-1 flex items-center justify-between rounded-2xl bg-clay-100 px-4 py-3 text-green-950 transition-colors hover:bg-[#f9e6c4]" @click="closeMenu(false)">
                  <span class="flex items-center gap-3"><LayoutDashboard class="h-[18px] w-[18px]" :stroke-width="1.9" /><span class="text-[15.5px] font-bold">{{ spaceName(auth.user.value.role) }}</span></span>
                  <ArrowRight class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" />
                </NuxtLink>
                <NuxtLink
                  v-for="l in activityLinks"
                  :key="l.key"
                  :to="l.to"
                  class="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-white/85 transition-colors hover:bg-white/[.08] hover:text-white"
                  @click="closeMenu(false)"
                >
                  <component :is="ACCOUNT_ICONS[l.key]" class="h-[18px] w-[22px] flex-none text-white/55" :stroke-width="1.9" />
                  <span class="flex-1 text-[15.5px] font-semibold">{{ l.label }}{{ l.key === 'favoris' && favoriteCount ? ` (${favoriteCount})` : '' }}</span>
                  <span v-if="l.key === 'messages' && unread.label.value" class="rounded-pill bg-clay-500 px-2 py-0.5 text-[12px] font-black text-white">{{ unread.label.value }}</span>
                </NuxtLink>
                <button
                  v-for="r in otherRoles"
                  :key="r"
                  type="button"
                  class="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left text-white/85 transition-colors hover:bg-white/[.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="switchingRole"
                  @click="pickRole(r)"
                >
                  <ArrowLeftRight class="h-[18px] w-[22px] flex-none text-white/55" :stroke-width="1.9" />
                  <span class="text-[15.5px] font-semibold">{{ switchingRole ? 'Changement…' : `Passer à l'${spaceName(r).toLowerCase()}` }}</span>
                </button>
              </template>
              <template v-else>
                <button type="button" class="mb-1 flex w-full cursor-pointer items-center justify-between rounded-2xl bg-clay-100 px-4 py-3.5 text-left text-green-950 transition-colors hover:bg-[#f9e6c4]" @click="login">
                  <span class="text-[15.5px] font-bold">Se connecter ou s'inscrire</span>
                  <ArrowRight class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" />
                </button>
                <NuxtLink to="/favoris" class="flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-white/85 transition-colors hover:bg-white/[.08] hover:text-white" @click="closeMenu(false)">
                  <Heart class="h-[18px] w-[22px] flex-none text-white/55" :stroke-width="1.9" />
                  <span class="text-[15.5px] font-semibold">Mes favoris{{ favoriteCount ? ` (${favoriteCount})` : '' }}</span>
                </NuxtLink>
              </template>
              <component
                :is="auth.user.value ? 'button' : NuxtLink"
                v-if="showPublishPromo"
                v-bind="auth.user.value ? { type: 'button', onClick: offerLandlordSpace } : { to: '/louer', onClick: () => closeMenu(false) }"
                class="flex w-full items-start gap-3.5 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-white/[.08]"
              >
                <House class="mt-0.5 h-[18px] w-[22px] flex-none text-clay-100" :stroke-width="1.9" />
                <span>
                  <span class="block text-[15.5px] font-bold">Mettre un bien en location</span>
                  <span class="mt-[3px] block text-[13.5px] leading-[1.5] text-white/55">Annonces, bail signé en ligne, loyers suivis et caution gardée par Ekaaro pendant le bail.</span>
                </span>
              </component>
              <button v-if="auth.user.value" type="button" class="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left text-[15.5px] font-bold text-[#f3b9a8] transition-colors hover:bg-white/[.08]" @click="handleLogout">
                Se déconnecter
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between gap-4 px-3 pb-2">
            <button type="button" class="flex items-center gap-2 rounded-pill bg-white/10 px-4 py-2.5 text-[14px] font-semibold transition-colors hover:bg-white/15" @click="openLang">
              <Globe class="h-4 w-4 text-white/70" :stroke-width="1.9" />Français · FCFA
            </button>
            <p class="m-0 flex items-center gap-1.5 text-[13.5px] text-white/50">
              <CircleQuestionMark class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Une question ? <NuxtLink :to="helpPath" class="font-bold text-white/80 underline-offset-2 hover:underline" @click="closeMenu(false)">Voir l'aide</NuxtLink>
            </p>
          </div>
        </div>
      </div>
    </template>
  </header>

  <LayoutSearchSheet v-model:open="searchOpen" />

  <!-- Compte (mobile) -->
  <LayoutBottomSheet v-model:open="accountOpen" :title="auth.user.value ? 'Mon compte' : 'Bienvenue sur Ekaaro'">
    <template v-if="auth.user.value">
      <div class="flex items-center gap-3.5 rounded-2xl bg-white p-4 shadow-hairline">
        <CoreAvatar :name="displayName" :avatar-url="auth.user.value?.avatar_url" :size="48" color="var(--color-green-700)" />
        <div class="min-w-0">
          <p class="m-0 truncate text-[16px] font-bold">{{ displayName }}</p>
          <p class="mb-0 mt-0.5 truncate text-[14px] text-[var(--text-faint)]">{{ auth.user.value.email }}</p>
        </div>
      </div>
      <p v-if="auth.user.value.status === 'restricted'" class="mb-0 mt-3 rounded-xl bg-warn-bg px-4 py-3 text-[14px] font-semibold text-warn-fg">
        Compte restreint — contactez le support si besoin.
      </p>
      <NuxtLink :to="spacePath" class="mt-3 flex items-center justify-between rounded-2xl bg-green-700 px-4 py-3.5 text-white shadow-action transition-transform active:scale-[.98]">
        <span class="text-[16px] font-bold">{{ spaceName(auth.user.value.role) }}</span>
        <ArrowRight class="h-[18px] w-[18px]" aria-hidden="true" :stroke-width="1.9" />
      </NuxtLink>
      <template v-if="otherRoles.length">
        <p class="mb-1.5 mt-5 text-[13px] font-black uppercase tracking-[.05em] text-[var(--text-faint)]">Basculer vers</p>
        <div class="overflow-hidden rounded-2xl bg-white shadow-hairline">
          <button
            v-for="r in otherRoles"
            :key="r"
            type="button"
            class="flex w-full items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5 text-left last:border-b-0 disabled:opacity-50"
            :disabled="switchingRole"
            @click="pickRole(r)"
          >
            <span class="text-[16px] font-semibold">{{ switchingRole ? 'Changement…' : spaceName(r) }}</span>
            <ArrowLeftRight class="h-4 w-4 text-[var(--text-faint)]" aria-hidden="true" :stroke-width="1.9" />
          </button>
        </div>
      </template>
    </template>
    <button v-else type="button" class="flex w-full items-center justify-center rounded-pill bg-[image:var(--action-primary)] py-3.5 text-[16px] font-bold text-white shadow-action transition-transform active:scale-[.98]" @click="login">
      Se connecter ou s'inscrire
    </button>

    <div class="mt-4 overflow-hidden rounded-2xl bg-white shadow-hairline">
      <button type="button" class="flex w-full items-center gap-3.5 border-b border-[var(--border-subtle)] px-4 py-3.5 text-left" @click="accountOpen = false; openLang()">
        <Globe class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="flex-1 text-[16px] font-semibold">Langue et devise</span><ChevronRight class="h-4 w-4 text-[var(--text-faint)]" aria-hidden="true" :stroke-width="1.9" />
      </button>
      <NuxtLink :to="helpPath" class="flex items-center gap-3.5 border-b border-[var(--border-subtle)] px-4 py-3.5">
        <CircleQuestionMark class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="flex-1 text-[16px] font-semibold">Aide</span><ChevronRight class="h-4 w-4 text-[var(--text-faint)]" aria-hidden="true" :stroke-width="1.9" />
      </NuxtLink>
      <NuxtLink to="/contact" class="flex items-center gap-3.5 px-4 py-3.5">
        <Mail class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="flex-1 text-[16px] font-semibold">Nous contacter</span><ChevronRight class="h-4 w-4 text-[var(--text-faint)]" aria-hidden="true" :stroke-width="1.9" />
      </NuxtLink>
    </div>

    <button v-if="auth.user.value" type="button" class="mt-4 w-full rounded-2xl bg-white px-4 py-3.5 text-left text-[16px] font-bold text-danger-fg shadow-hairline" @click="accountOpen = false; handleLogout()">
      Se déconnecter
    </button>
  </LayoutBottomSheet>

  <!-- Langue et devise -->
  <CoreModal :open="langOpen" title="Langue et devise" width="560px" @close="langOpen = false">
    <p class="mb-3 mt-0 text-[13px] font-bold uppercase tracking-label text-[var(--text-faint)]">Langue</p>
    <div class="rounded-md border-[1.5px] border-green-600 bg-green-50 px-4 py-3.5">
      <p class="m-0 text-[15px] font-bold">Français</p>
      <p class="mb-0 mt-[3px] text-[14px] text-[var(--text-muted)]">Seule langue disponible pour l'instant.</p>
    </div>
    <p class="mb-3 mt-6 text-[13px] font-bold uppercase tracking-label text-[var(--text-faint)]">Devise</p>
    <div class="rounded-md border border-[var(--border-default)] bg-white px-4 py-3.5">
      <p class="m-0 text-[15px] font-bold">Franc CFA (FCFA)</p>
      <p class="mb-0 mt-[3px] text-[14px] text-[var(--text-muted)]">Tous les prix, loyers et paiements sont en FCFA.</p>
      <ul v-if="rates.length" class="mb-0 mt-2.5 list-none p-0 text-[14px] text-[var(--text-secondary)]">
        <li v-for="r in rates" :key="r.currency_code" class="font-mono">{{ rateLine(r) }}</li>
      </ul>
      <p v-if="rates.length" class="mb-0 mt-1.5 text-[13px] text-[var(--text-faint)]">Équivalents indicatifs, pour se repérer depuis l'étranger.</p>
    </div>
  </CoreModal>
</template>
