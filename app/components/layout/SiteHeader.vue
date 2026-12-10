<script setup lang="ts">
import { ArrowLeftRight, ArrowRight, CalendarDays, ChevronRight, CircleQuestionMark, Globe, Heart, House, LayoutDashboard, ListChecks, Mail, MessageSquare, UserRound, Wrench } from '@lucide/vue'
import type { UserRole } from '~/types/auth'
import { roleHomePath, roleLabel } from '~/utils/roleRoutes'
import { accountLinks, canPublish, type AccountLinkKey } from '~/utils/accountMenu'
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
/** Pastille sur la pilule du menu fermé : un message non lu se voit sans l'ouvrir. */
const hasUnread = computed(() => !!auth.user.value && !!unread.label.value)
/** « Devenir hôte » : proposé aux visiteurs et aux comptes qui ne peuvent pas encore publier ; un pro retrouve son espace. */
const isPublisher = computed(() => canPublish(auth.user.value?.role))
const showPublishPromo = computed(() => !isPublisher.value && !otherRoles.value.some(r => canPublish(r)) && auth.user.value?.role !== 'admin' && auth.user.value?.role !== 'artisan')

const displayName = computed(() => {
  const u = auth.user.value
  if (!u) return 'Invité'
  return [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email
})

/** Comptes multiples (ex. locataire + bailleur) — GET /auth/roles n'est interrogé qu'à l'ouverture du menu. */
const otherRoles = ref<UserRole[]>([])
const rolesLoaded = ref(false)
const switchingRole = ref(false)

async function ensureRoles() {
  if (auth.user.value) unread.refresh()
  if (!auth.user.value || rolesLoaded.value) return
  try {
    const res = await auth.fetchRoles()
    otherRoles.value = res.roles.filter(r => r !== res.active_role)
    rolesLoaded.value = true
  } catch {
    // Silencieux — sans la liste des rôles, "Mon espace" reste utilisable seul.
  }
}

async function pickRole(role: UserRole) {
  if (switchingRole.value) return
  switchingRole.value = true
  try {
    await auth.switchRole(role)
    rolesLoaded.value = false
    closeMenu()
    navigateTo(roleHomePath(role))
  } catch {
    // Le rôle actif reste inchangé si le switch échoue côté API.
  } finally {
    switchingRole.value = false
  }
}

async function handleLogout() {
  await auth.logout()
  otherRoles.value = []
  rolesLoaded.value = false
  closeMenu()
  navigateTo('/')
}

const menuOpen = ref(false)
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
  closeMenu()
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
/** Retour à la page courante après la connexion (la fiche d'un logement, par exemple). */
const loginLink = computed(() => (route.path === '/' || route.path === '/connexion' ? '/connexion' : { path: '/connexion', query: { redirect: route.fullPath } }))

/*
 * Pilule de recherche (≥ lg). Sur l'accueil, la grande barre du héros fait déjà le travail : la
 * pilule de l'en-tête n'apparaît qu'une fois ce héros dépassé (comme la barre repliée d'Airbnb).
 * Ailleurs, elle est toujours là.
 */
const HERO_SCROLL = 420
const scrolled = ref(false)
function onScroll() {
  scrolled.value = window.scrollY > HERO_SCROLL
}
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
const showPill = computed(() => route.path !== '/' || scrolled.value)

/*
 * Sous lg, pas de menu déroulant : la barre d'onglets du bas couvre déjà la
 * navigation. L'en-tête porte une longue pilule de recherche (résumé de la
 * recherche en cours sur /recherche), et l'avatar à son bout ouvre une feuille
 * « compte » limitée à ce que la barre du bas n'offre pas : langue, aide,
 * contact, changement d'espace, déconnexion.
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
})

function closeMenu() {
  menuOpen.value = false
}
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-sand-300 bg-[rgba(250,248,244,.88)] backdrop-blur-[14px]">
    <!-- Sous lg, la marque et la navigation vivent ailleurs (bannière d'app, barre d'onglets du bas) : l'en-tête ne garde que la pilule de recherche. -->
    <div class="mx-auto flex h-[72px] max-w-[1240px] items-center justify-center gap-[22px] px-4 sm:px-[26px] lg:justify-between">
      <NuxtLink to="/" class="hidden items-center gap-2.5 lg:flex">
        <img src="/images/logo.png" alt="Bayo" class="h-8 w-8 rounded-[9px]" width="32" height="32">
        <span class="font-display text-[22px] font-extrabold tracking-[-.025em] text-green-900">Bayo</span>
      </NuxtLink>

      <!-- Grand écran : pilule de recherche centrée (voir SearchPill) ; la navigation (Aide, Contact…) vit dans le menu. -->
      <div class="hidden min-w-0 flex-1 justify-center lg:flex">
        <Transition name="im-pill">
          <LayoutSearchPill v-if="showPill" />
        </Transition>
      </div>

      <!-- Mobile : longue pilule de recherche + avatar (compte) -->
      <div class="flex h-14 w-full max-w-[28rem] items-center rounded-pill border border-[var(--border-default)] bg-white p-1.5 shadow-card lg:hidden">
        <button
          type="button"
          class="flex h-full min-w-0 flex-1 items-center gap-3 rounded-pill pl-3.5 pr-2 text-left transition-transform duration-[var(--duration-fast)] active:scale-[.98]"
          :aria-expanded="searchOpen"
          @click="searchOpen = true"
        >
          <span class="flex-none text-green-700"><LayoutNavIcon name="search" :size="22" /></span>
          <span class="min-w-0">
            <span class="block truncate text-[16px] font-extrabold leading-tight text-[var(--text-primary)]">{{ searchSummary.title }}</span>
            <span class="mt-0.5 block truncate text-[13px] leading-tight text-[var(--text-muted)]">{{ searchSummary.subtitle }}</span>
          </span>
        </button>
        <span class="mx-1.5 h-7 w-px flex-none bg-sand-300" />
        <button
          type="button"
          class="flex-none rounded-pill transition-transform duration-[var(--duration-fast)] active:scale-95"
          :aria-expanded="accountOpen"
          aria-label="Mon compte"
          @click="openAccount"
        >
          <CoreAvatar v-if="auth.user.value" :name="displayName" :avatar-url="auth.user.value.avatar_url" :size="42" color="var(--color-green-700)" />
          <span v-else class="grid h-[42px] w-[42px] place-items-center rounded-pill bg-green-700 text-white"><LayoutNavIcon name="user" :size="22" /></span>
        </button>
      </div>

      <div class="hidden items-center gap-2.5 lg:flex">
        <NuxtLink :to="isPublisher ? spacePath : '/louer'" class="hidden rounded-pill px-3.5 py-2.5 text-[15px] font-bold text-sand-900 transition-colors hover:bg-sand-100 lg:inline-flex">
          {{ isPublisher ? 'Mon espace pro' : 'Publier un bien' }}
        </NuxtLink>
        <!-- Pas de globe ici : une seule langue et une seule devise, la fenêtre « Langue et devise » reste dans le menu. -->
        <button
          type="button"
          class="relative flex items-center gap-[9px] rounded-pill border bg-white py-[5px] pl-[13px] pr-[6px] shadow-card transition-[box-shadow,border-color] duration-[var(--duration-base)] hover:shadow-raised"
          :class="menuOpen ? 'border-green-600 shadow-raised' : 'border-[var(--border-default)]'"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen; if (menuOpen) ensureRoles()"
        >
          <!-- Les trois traits se croisent en ✕ quand le menu est ouvert. -->
          <span class="flex flex-col gap-[3px]">
            <span class="h-0.5 w-4 rounded-sm bg-sand-900 transition-transform duration-[var(--duration-base)] ease-[var(--ease-standard)]" :class="menuOpen ? 'translate-y-[5px] rotate-45' : ''" />
            <span class="h-0.5 w-4 rounded-sm bg-sand-900 transition-[opacity,transform] duration-[var(--duration-base)]" :class="menuOpen ? 'scale-x-0 opacity-0' : ''" />
            <span class="h-0.5 w-4 rounded-sm bg-sand-900 transition-transform duration-[var(--duration-base)] ease-[var(--ease-standard)]" :class="menuOpen ? '-translate-y-[5px] -rotate-45' : ''" />
          </span>
          <span class="text-[15px] font-bold text-sand-900">Menu</span>
          <CoreAvatar :name="displayName" :avatar-url="auth.user.value?.avatar_url" :size="32" color="var(--color-green-700)" />
          <span v-if="hasUnread" class="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-pill border-2 border-white bg-clay-500" aria-label="Messages non lus" />
        </button>
      </div>
    </div>

    <!-- Menu utilisateur (desktop — sur mobile : feuilles recherche et compte ci-dessous) -->
    <template v-if="menuOpen">
      <div class="fixed inset-0 z-[44]" @click="closeMenu" />
      <div class="absolute right-[26px] top-[66px] z-[45] w-80 animate-[im-rise_.2s_ease_both] rounded-xl border border-[var(--border-subtle)] bg-white p-2 shadow-panel">
        <!-- 1. Activité : ce que l'on rouvre le plus souvent (visiteur : connexion d'abord). -->
        <template v-if="auth.user.value">
          <NuxtLink
            v-for="l in activityLinks"
            :key="l.key"
            :to="l.to"
            class="flex items-center gap-3.5 rounded-md px-3.5 py-3 hover:bg-sand-100"
            @click="closeMenu"
          >
            <component :is="ACCOUNT_ICONS[l.key]" class="h-[18px] w-[22px] flex-none" :class="l.key === 'favoris' ? 'text-fav' : ''" :stroke-width="1.9" />
            <span class="flex-1 text-[16px] font-semibold">{{ l.label }}{{ l.key === 'favoris' && favoriteCount ? ` (${favoriteCount})` : '' }}</span>
            <span v-if="l.key === 'messages' && unread.label.value" class="rounded-pill bg-clay-500 px-2 py-0.5 text-[12px] font-black text-white">{{ unread.label.value }}</span>
          </NuxtLink>
          <div v-if="activityLinks.length" class="my-2 h-px bg-sand-200" />
        </template>
        <template v-else>
          <NuxtLink :to="loginLink" class="block rounded-md px-3.5 py-3 text-[16px] font-bold hover:bg-sand-100" @click="closeMenu">
            Se connecter ou s'inscrire
          </NuxtLink>
          <NuxtLink to="/favoris" class="flex items-center gap-3.5 rounded-md px-3.5 py-3 hover:bg-sand-100" @click="closeMenu">
            <Heart class="h-[18px] w-[22px] flex-none text-fav" :stroke-width="1.9" />
            <span class="text-[16px] font-semibold">Mes favoris{{ favoriteCount ? ` (${favoriteCount})` : '' }}</span>
          </NuxtLink>
          <div class="my-2 h-px bg-sand-200" />
        </template>

        <!-- 2. Compte et aide -->
        <button type="button" class="flex w-full items-center gap-3.5 rounded-md px-3.5 py-3 text-left hover:bg-sand-100" @click="openLang">
          <Globe class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="text-[16px] font-semibold">Langue et devise</span>
        </button>
        <NuxtLink :to="helpPath" class="flex items-center gap-3.5 rounded-md px-3.5 py-3 hover:bg-sand-100" @click="closeMenu">
          <CircleQuestionMark class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="text-[16px] font-semibold">Aide</span>
        </NuxtLink>
        <NuxtLink to="/contact" class="flex items-center gap-3.5 rounded-md px-3.5 py-3 hover:bg-sand-100" @click="closeMenu">
          <Mail class="h-[18px] w-[22px] flex-none" :stroke-width="1.9" /><span class="text-[16px] font-semibold">Nous contacter</span>
        </NuxtLink>
        <div class="my-2 h-px bg-sand-200" />

        <!-- 3. Changer d'espace / devenir hôte -->
        <template v-if="auth.user.value">
          <NuxtLink :to="spacePath" class="flex items-center gap-3.5 rounded-md px-3.5 py-3 hover:bg-green-50" @click="closeMenu">
            <LayoutDashboard class="h-[18px] w-[22px] flex-none text-green-700" :stroke-width="1.9" />
            <span class="text-[16px] font-bold text-green-700">Mon espace ({{ roleLabel(auth.user.value.role) }})</span>
          </NuxtLink>
          <button
            v-for="r in otherRoles"
            :key="r"
            type="button"
            class="flex w-full items-center gap-3.5 rounded-md px-3.5 py-3 text-left hover:bg-sand-100 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="switchingRole"
            @click="pickRole(r)"
          >
            <ArrowLeftRight class="h-[18px] w-[22px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" />
            <span class="text-[16px] font-semibold">{{ switchingRole ? 'Changement…' : `Basculer vers l'espace ${roleLabel(r).toLowerCase()}` }}</span>
          </button>
        </template>
        <NuxtLink v-if="showPublishPromo" to="/louer" class="flex items-start gap-3.5 rounded-md px-3.5 py-3 hover:bg-clay-50" @click="closeMenu">
          <House class="mt-0.5 h-[18px] w-[22px] flex-none text-clay-700" :stroke-width="1.9" />
          <span>
            <p class="m-0 text-[16px] font-bold">Mettre un bien en location</p>
            <p class="mb-0 mt-[3px] text-[14px] leading-[1.5] text-[var(--text-muted)]">Annonces, bail signé en ligne, loyers suivis et caution gardée par Bayo pendant le bail.</p>
          </span>
        </NuxtLink>

        <!-- 4. Identité et déconnexion -->
        <template v-if="auth.user.value">
          <div class="my-2 h-px bg-sand-200" />
          <div class="px-3.5 py-2">
            <p class="m-0 truncate text-[15px] font-bold">{{ displayName }}</p>
            <p class="mb-0 mt-0.5 truncate text-[13px] text-[var(--text-faint)]">{{ auth.user.value.email }}</p>
            <p v-if="auth.user.value.status === 'restricted'" class="mb-0 mt-1.5 text-[13px] font-semibold text-clay-700">
              Compte restreint — contactez le support si besoin.
            </p>
          </div>
          <button type="button" class="block w-full rounded-md px-3.5 py-3 text-left text-[16px] font-bold text-danger-fg hover:bg-sand-100" @click="handleLogout">
            Se déconnecter
          </button>
        </template>
      </div>
    </template>
  </header>

  <LayoutSearchSheet v-model:open="searchOpen" />

  <!-- Compte (mobile) -->
  <LayoutBottomSheet v-model:open="accountOpen" :title="auth.user.value ? 'Mon compte' : 'Bienvenue sur Bayo'">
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
        <span class="text-[16px] font-bold">Mon espace {{ roleLabel(auth.user.value.role).toLowerCase() }}</span>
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
            <span class="text-[16px] font-semibold">{{ switchingRole ? 'Changement…' : `Espace ${roleLabel(r).toLowerCase()}` }}</span>
            <ArrowLeftRight class="h-4 w-4 text-[var(--text-faint)]" aria-hidden="true" :stroke-width="1.9" />
          </button>
        </div>
      </template>
    </template>
    <NuxtLink v-else :to="loginLink" class="flex items-center justify-center rounded-pill bg-[image:var(--action-primary)] py-3.5 text-[16px] font-bold text-white shadow-action transition-transform active:scale-[.98]">
      Se connecter ou s'inscrire
    </NuxtLink>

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
