<script setup lang="ts">
import { ArrowLeft, Check, House, Link2, MapPin, MessageCircle, ShieldCheck, Star, Store, UserRound } from '@lucide/vue'
import type { PropertySearchResult, ReviewItem } from '~/types/property'
import type { UserRole } from '~/types/auth'
import { flattenSearchResults } from '~/utils/propertyListing'
import { personName } from '~/utils/avatar'
import { displayName } from '~/utils/displayName'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { ROLE_LABELS, roleHomePath } from '~/utils/roleRoutes'
import { classifyRental, displayPrice, mapLimited, modeFromCard, type RentalMode } from '~/utils/rentalMode'
import { recallSearch } from '~/utils/searchPill'
import { frDate } from '~/utils/dates'

const route = useRoute()
const router = useRouter()
const ownerId = String(route.params.id)
const searchApi = usePropertySearchApi()
const reviewsApi = useReviewsApi()
const messagingApi = useMessagingApi()
const favorites = usePropertyFavorites()
const currentUser = useAuthUser()
const requestUrl = useRequestURL()

/** Biens par page de vitrine : l'API en renvoie 20 par défaut, ce qui coupait la liste sans le dire. */
const PAGE_SIZE = 50

/**
 * Chargée côté serveur (Lot 56) : un lien de vitrine partagé sur WhatsApp
 * affiche le nom et la présentation du propriétaire, plus une page vide.
 * `notFound` distingue un compte inexistant d'une panne (avant : « introuvable » dans les deux cas).
 */
const { data: storefront, error, status, refresh } = await useAsyncData(`vitrine-${ownerId}`, async () => {
  try {
    return await searchApi.fetchOwnerStorefront(ownerId, { limit: PAGE_SIZE })
  } catch (e) {
    // Le code HTTP doit survivre au passage serveur → client (l'erreur est sérialisée dans le payload).
    throw createError({ statusCode: e instanceof ApiRequestError && e.status ? e.status : 500 })
  }
})
const notFound = computed(() => error.value?.statusCode === 404 || error.value?.statusCode === 400)
const state = computed<'loading' | 'success' | 'error'>(() => (status.value === 'pending' ? 'loading' : error.value || !storefront.value ? 'error' : 'success'))

/* ---- Biens suivants (au-delà de la première page) ---- */
const morePages = ref<PropertySearchResult[]>([])
const loadedPage = ref(1)
const moreLoading = ref(false)
const moreError = ref(false)
const properties = computed(() => [...((storefront.value?.properties.data ?? []) as PropertySearchResult[]), ...morePages.value])
const hasMore = computed(() => !!storefront.value && loadedPage.value < (storefront.value.properties.totalPages ?? 1))
async function loadMore() {
  moreLoading.value = true
  moreError.value = false
  try {
    const res = await searchApi.fetchOwnerStorefront(ownerId, { limit: PAGE_SIZE, page: loadedPage.value + 1 })
    morePages.value = [...morePages.value, ...(res.properties.data as PropertySearchResult[])]
    loadedPage.value += 1
  } catch {
    moreError.value = true
  } finally {
    moreLoading.value = false
  }
}

/**
 * Le chiffre de la vitrine et le titre de la liste comptent la même chose : les
 * logements affichés. Avant, la tuile montrait `properties.total` (des biens, toutes
 * pages confondues) au-dessus d'une liste de logements de la première page seulement.
 */
const listings = computed(() => flattenSearchResults(properties.value))
const listingCount = computed(() => (listings.value.length > 1 ? `${listings.value.length} logements disponibles` : `${listings.value.length} logement disponible`))
const listingTile = computed(() => `${listings.value.length}${hasMore.value ? '+' : ''}`)

/**
 * Prix et unité (« / nuit », « / mois ») de chaque carte, comme dans la recherche et les favoris :
 * sans eux, un séjour à 20 000 F la nuit se lisait comme un loyer. Lus sur la carte si l'API
 * les donne, sinon dans la grille tarifaire du logement (chargée côté client).
 */
const modeByUnit = ref<Record<string, RentalMode>>({})
async function classifyListings() {
  const todo = listings.value.filter(c => !modeByUnit.value[c.unitId])
  const modes = await mapLimited(todo, 6, async c => {
    const known = modeFromCard(c)
    if (known) return known
    try {
      return classifyRental(await searchApi.fetchPricing(c.unitId), c.price)
    } catch {
      return null
    }
  })
  const next = { ...modeByUnit.value }
  todo.forEach((c, i) => { if (modes[i]) next[c.unitId] = modes[i]! })
  modeByUnit.value = next
}
onMounted(() => watch(listings, classifyListings, { immediate: true }))
const cards = computed(() => listings.value.map(c => {
  const d = displayPrice(modeByUnit.value[c.unitId], c.price)
  return { listing: { ...c, price: d.price }, suffix: d.suffix }
}))

useSeoMeta({
  title: () => storefront.value?.profile.display_name ?? 'Vitrine',
  description: () => storefront.value?.profile.bio || (storefront.value ? `Les logements de ${storefront.value.profile.display_name} sur Ekaaro.` : undefined),
  ogTitle: () => (storefront.value ? `${storefront.value.profile.display_name} · Ekaaro` : undefined),
  ogDescription: () => storefront.value?.profile.bio || (storefront.value ? `${listingCount.value} sur Ekaaro.` : undefined),
  ogUrl: () => `${requestUrl.origin}${route.path}`
})

const roleText = computed(() => {
  const role = storefront.value?.profile.role
  return role && role in ROLE_LABELS ? ROLE_LABELS[role as UserRole] : ''
})

/**
 * Aucun avis « par propriétaire » côté API : on réunit ceux des biens de cette vitrine
 * (`GET /reviews/property/:id`), bornés par la même pagination que la liste.
 */
const reviews = ref<ReviewItem[]>([])
async function loadReviews(list: PropertySearchResult[]) {
  const all = await mapLimited(list, 6, p => reviewsApi.fetchByProperty(p.id).catch(() => [] as ReviewItem[]))
  reviews.value = all.flat().sort((a, b) => b.created_at.localeCompare(a.created_at))
}
const totalReviews = computed(() => reviews.value.length)
const avgRating = computed(() => (totalReviews.value ? reviews.value.reduce((sum, r) => sum + r.rating, 0) / totalReviews.value : null))
const ratingText = computed(() => avgRating.value?.toFixed(1).replace('.', ',') ?? '')
const ratingBars = computed(() => [5, 4, 3, 2, 1].map(note => ({ note, count: reviews.value.filter(r => Math.round(r.rating) === note).length })))
const REVIEW_PREVIEW = 4
const allReviews = ref(false)
const shownReviews = computed(() => (allReviews.value ? reviews.value : reviews.value.slice(0, REVIEW_PREVIEW)))

/* ---- Ses logements, rangés par usage, et les quartiers où il y en a ---- */
const groups = computed(() => [
  { key: 'mois', title: 'Pour y habiter', items: cards.value.filter(c => !c.suffix?.includes('nuit')) },
  { key: 'nuit', title: 'Pour quelques nuits', items: cards.value.filter(c => c.suffix?.includes('nuit')) }
].filter(g => g.items.length))
const places = computed(() => {
  const count = new Map<string, number>()
  for (const p of properties.value) {
    const name = [p.neighborhood?.name, p.city?.name].filter(Boolean).map(displayName).join(', ')
    if (name) count.set(name, (count.get(name) ?? 0) + Math.max(1, p.units.length))
  }
  return [...count].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n)
})
const cities = computed(() => [...new Set(properties.value.map(p => displayName(p.city?.name)).filter(Boolean))].join(', '))
const coverPhoto = computed(() => listings.value.map(l => l.photoUrl).find(Boolean) ?? null)

/* ---- Rubriques : la barre reste sous le menu et amène à chaque partie ---- */
const SECTIONS = [{ id: 'apropos', label: 'À propos' }, { id: 'logements', label: 'Logements' }, { id: 'avis', label: 'Avis' }]
function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/* ---- Retour : la page d'où l'on vient (fiche, recherche), sinon la dernière recherche ---- */
const backTo = ref('/recherche')
const hasHistory = ref(false)
onMounted(() => {
  hasHistory.value = typeof router.options.history.state.back === 'string'
  backTo.value = recallSearch()
})
function goBack() {
  if (hasHistory.value) router.back()
  else navigateTo(backTo.value)
}

onMounted(() => {
  favorites.ensureLoaded()
  shareUrl.value = `${window.location.origin}${route.path}`
  if (storefront.value) loadReviews(storefront.value.properties.data as PropertySearchResult[])
  // Retour de connexion après « Se connecter pour écrire » : on ouvre la conversation demandée.
  if (route.query.action === 'contact') {
    router.replace({ query: { ...route.query, action: undefined } })
    if (currentUser.value) contactOwner()
  }
})

function formatMemberSince(iso: string) {
  return frDate(iso, { month: 'long', year: 'numeric' })
}
function openListing(l: (typeof listings.value)[number]) {
  if (l.virtual || !l.propertyId) return
  navigateTo(`/biens/${l.propertyId}?unit=${l.unitId}`)
}
/** Sans compte : la fenêtre de connexion s'ouvre sur la vitrine, puis l'action reprend. */
const { openAuth } = useAuthModal()
const toggleFavorite = useFavoriteToggle()
async function onFavorite(l: (typeof listings.value)[number]) {
  if (!l.propertyId) return
  await toggleFavorite(l.propertyId)
}

/* ---- Contacter le propriétaire (avant : lien vers le formulaire de contact d'Ekaaro) ---- */
const isSelf = computed(() => !!currentUser.value && currentUser.value.id === ownerId)
const contactLoading = ref(false)
const contactError = ref('')
async function contactOwner() {
  if (!currentUser.value) {
    openAuth({ reason: 'écrire au propriétaire', initialRole: 'locataire', onSuccess: () => contactOwner() })
    return
  }
  // Une conversation porte sur un logement : celle du premier logement de la vitrine.
  const unitId = listings.value.find(l => !l.virtual)?.unitId
  if (!unitId) return
  contactLoading.value = true
  contactError.value = ''
  try {
    const conv = await messagingApi.openConversation(unitId, ownerId)
    const home = roleHomePath(currentUser.value.role)
    await navigateTo({ path: `${home === '/' ? '/locataire' : home}/messages`, query: { conversation: conv.id } })
  } catch (e) {
    contactError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'La conversation n\'a pas pu être ouverte.') : 'La conversation n\'a pas pu être ouverte.'
  } finally {
    contactLoading.value = false
  }
}

/* ---- Partage : l'URL est lue au montage (`location` n'existe pas dans un template Vue : le bouton plantait) ---- */
const linkCopied = ref(false)
const shareUrl = ref('')
async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    linkCopied.value = true
    setTimeout(() => { linkCopied.value = false }, 2000)
  } catch {
    linkCopied.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[1180px] animate-[im-fade_.3s_ease_backwards] px-4 pb-[70px] pt-6 sm:px-[26px]">
    <a :href="backTo" class="mb-5 inline-flex items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-4 py-[9px] text-[15px] font-semibold text-sand-900 transition-colors hover:border-green-600 hover:text-green-700" @click.prevent="goBack">
      <ArrowLeft class="h-4 w-4" :stroke-width="2" />Retour
    </a>

    <div v-if="state === 'loading'" class="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div class="grid grid-cols-1 gap-[22px] sm:grid-cols-2">
        <DataSkeletonCard v-for="i in 4" :key="i" :height="168" :lines="2" />
      </div>
      <DataSkeletonCard :height="300" :lines="1" class="order-first lg:order-none" />
    </div>

    <div v-else-if="state === 'error' && notFound" class="rounded-2xl border border-dashed border-[var(--border-default)] bg-white px-6 py-12 text-center">
      <div class="mx-auto grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><Store class="h-5 w-5" :stroke-width="1.9" /></div>
      <p class="mb-0 mt-4 text-[16px] font-bold">Cette vitrine n'existe pas ou plus</p>
      <p class="mx-auto mb-4.5 mt-1.5 max-w-[420px] text-[15px] text-[var(--text-muted)]">Le lien est peut-être incomplet. Les logements disponibles restent consultables dans la recherche.</p>
      <NuxtLink to="/recherche" class="inline-block rounded-pill bg-[image:var(--action-primary)] px-6 py-3 text-[15px] font-bold text-white shadow-cta">Voir les logements</NuxtLink>
    </div>

    <FeedbackAlertBanner v-else-if="state === 'error' || !storefront" tone="danger">
      Impossible de charger cette vitrine pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="refresh()">Réessayer</button>
    </FeedbackAlertBanner>

    <template v-else>
      <!-- En tête : une image de ses logements posée sur une seconde carte, et qui loue. -->
      <header class="grid grid-cols-1 gap-7 lg:grid-cols-[520px_minmax(0,1fr)] lg:items-center lg:gap-14">
        <div class="relative">
          <div class="absolute -inset-x-2 bottom-3 top-2 -rotate-[3deg] rounded-[30px] bg-sand-300" aria-hidden="true" />
          <div class="relative overflow-hidden rounded-[28px] border-[6px] border-white bg-green-50 shadow-lift">
            <img v-if="coverPhoto" :src="coverPhoto" :alt="`Un logement de ${storefront.profile.display_name}`" class="aspect-[16/10] w-full object-cover">
            <div v-else class="grid aspect-[16/10] place-items-center text-green-700"><House class="h-12 w-12" :stroke-width="1.4" /></div>
          </div>
        </div>

        <div class="min-w-0">
          <p class="m-0 text-[15px] text-[var(--text-muted)]">{{ roleText || 'Propriétaire' }} sur Ekaaro depuis {{ formatMemberSince(storefront.profile.member_since) }}</p>
          <div class="mt-3 flex items-center gap-4">
            <span class="relative flex-none">
              <CoreAvatar :name="storefront.profile.display_name" :avatar-url="storefront.profile.avatar_url" :size="64" color="var(--color-green-700)" />
              <span v-if="storefront.profile.is_verified" class="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-[3px] border-[var(--surface-page)] bg-clay-500 text-white" aria-hidden="true"><House class="h-3.5 w-3.5" :stroke-width="2.6" /></span>
            </span>
            <h1 class="m-0 min-w-0 text-balance font-display text-[34px] font-extrabold leading-[1.05] tracking-[-.04em] sm:text-[44px]">{{ storefront.profile.display_name }}</h1>
          </div>
          <ul class="m-0 mt-5 flex list-none flex-col gap-2.5 p-0 text-[16px] text-[var(--text-secondary)]">
            <li v-if="avgRating" class="flex items-center gap-2.5"><Star class="h-[18px] w-[18px] flex-none fill-current text-clay-500" :stroke-width="1.6" /><span><b>{{ ratingText }}</b> · <button type="button" class="underline underline-offset-4" @click="goTo('avis')">{{ totalReviews }} avis de locataires</button></span></li>
            <li v-if="cities" class="flex items-center gap-2.5"><MapPin class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.8" />{{ cities }}</li>
            <li class="flex items-center gap-2.5"><House class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.8" />{{ listingCount }}</li>
          </ul>
          <p class="mb-2 mt-5 text-[13px] font-bold text-[var(--text-muted)]">Partager</p>
          <div class="flex flex-wrap gap-2">
            <a :href="`https://wa.me/?text=${encodeURIComponent(shareUrl)}`" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-4 py-2 text-[14px] font-bold hover:border-green-600"><MessageCircle class="h-4 w-4" :stroke-width="1.9" />WhatsApp</a>
            <button type="button" class="inline-flex items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-4 py-2 text-[14px] font-bold hover:border-green-600" @click="copyLink">
              <component :is="linkCopied ? Check : Link2" class="h-4 w-4" :stroke-width="1.9" />{{ linkCopied ? 'Lien copié' : 'Copier le lien' }}
            </button>
          </div>
        </div>
      </header>

      <div class="sticky top-[86px] z-10 mt-9 flex items-center justify-between gap-3 rounded-pill border border-sand-300 bg-white/[.97] p-1.5 shadow-soft backdrop-blur">
        <nav class="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Rubriques">
          <button v-for="x in SECTIONS" :key="x.id" type="button" class="flex-none rounded-pill px-3 py-2 text-[15px] font-bold text-[var(--text-secondary)] hover:bg-sand-100 sm:px-4" @click="goTo(x.id)">{{ x.label }}</button>
        </nav>
        <CoreButton v-if="listings.length && !isSelf" class="flex-none" :disabled="contactLoading" @click="contactOwner">
          {{ contactLoading ? 'Ouverture…' : 'Écrire' }}
        </CoreButton>
      </div>
      <p v-if="contactError" class="mb-0 mt-2 text-right text-[14px] font-semibold text-danger-fg">{{ contactError }}</p>
      <p v-if="isSelf" class="mb-0 mt-3 rounded-md bg-sand-100 px-3 py-2.5 text-[14px] text-[var(--text-muted)]">C'est votre vitrine, telle que la voient les visiteurs.</p>

      <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-12">
        <div class="min-w-0">
          <section id="apropos" class="scroll-mt-[160px]">
            <h2 class="mb-3 mt-0 font-display text-[24px] font-extrabold tracking-[-.03em]">À propos</h2>
            <p v-if="storefront.profile.bio" class="m-0 whitespace-pre-line text-[16px] leading-[1.65] text-[var(--text-secondary)]">{{ storefront.profile.bio }}</p>
            <FeedbackEmptyState v-else compact :icon="UserRound" title="Pas encore de présentation" :description="`${storefront.profile.display_name} n’a pas encore écrit quelques mots.`" />
          </section>

          <section id="logements" class="mt-11 scroll-mt-[160px]">
            <FeedbackEmptyState v-if="!listings.length" :icon="House" title="Aucune annonce en ligne pour le moment" description="Les logements de ce compte sont occupés ou ne sont pas listés publiquement." action-label="Voir les logements" to="/recherche" action-tone="secondary" />
            <template v-for="g in groups" :key="g.key">
              <h2 class="mb-4 mt-0 font-display text-[24px] font-extrabold tracking-[-.03em] [&:not(:first-child)]:mt-10">{{ g.title }} <span class="ml-1 text-[15px] font-semibold text-[var(--text-faint)]">{{ g.items.length }}</span></h2>
              <div class="grid grid-cols-1 gap-[22px] sm:grid-cols-2">
                <SearchPropertyCard
                  v-for="{ listing: l, suffix } in g.items"
                  :key="l.unitId"
                  :listing="l"
                  :price-suffix="suffix"
                  :favorite="l.propertyId ? favorites.isFavoriteProperty(l.propertyId) : false"
                  @open="openListing(l)"
                  @favorite="onFavorite(l)"
                />
              </div>
            </template>
            <div v-if="hasMore" class="mt-8 flex flex-col items-center gap-2">
              <CoreButton tone="secondary" pill :disabled="moreLoading" @click="loadMore">{{ moreLoading ? 'Chargement…' : 'Afficher plus de logements' }}</CoreButton>
              <p v-if="moreError" class="m-0 text-[14px] font-semibold text-danger-fg">Le chargement a échoué. Réessayez.</p>
            </div>
          </section>

          <section id="avis" class="mt-11 scroll-mt-[160px]">
            <h2 class="mb-4 mt-0 font-display text-[24px] font-extrabold tracking-[-.03em]">Ce qu’en disent les locataires</h2>
            <FeedbackEmptyState v-if="!totalReviews" compact :icon="Star" title="Aucun avis pour l’instant" description="Les avis apparaissent après un séjour ou une location." />
            <template v-else>
              <div class="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-card bg-white p-6 shadow-soft">
                <p class="m-0 text-center">
                  <span class="block font-display text-[52px] font-extrabold leading-none tracking-[-.04em]">{{ ratingText }}</span>
                  <span class="mt-1 block text-[14px] text-[var(--text-muted)]">{{ totalReviews }} avis</span>
                </p>
                <ul class="m-0 min-w-[200px] flex-1 list-none p-0">
                  <li v-for="b in ratingBars" :key="b.note" class="flex items-center gap-3 py-1 text-[13px] font-semibold text-[var(--text-muted)]">
                    <span class="w-2">{{ b.note }}</span>
                    <span class="h-1.5 flex-1 overflow-hidden rounded-pill bg-sand-200"><span class="block h-full rounded-pill bg-clay-500" :style="{ width: `${(b.count / totalReviews) * 100}%` }" /></span>
                    <span class="w-6 text-right">{{ b.count }}</span>
                  </li>
                </ul>
              </div>
              <ul class="m-0 list-none p-0">
                <li v-for="r in shownReviews" :key="r.id" class="flex gap-3.5 border-b border-sand-300 py-5 last:border-b-0">
                  <CoreAvatar :name="personName(r.reviewer.first_name, r.reviewer.last_name) || 'Locataire'" :avatar-url="r.reviewer.avatar_url" :size="42" color="var(--color-green-600)" />
                  <div class="min-w-0 flex-1">
                    <p class="m-0 flex items-center justify-between gap-3 text-[15px] font-bold">
                      {{ personName(r.reviewer.first_name, r.reviewer.last_name) || 'Locataire' }}
                      <span class="inline-flex items-center gap-1"><Star class="h-4 w-4 fill-current text-clay-500" :stroke-width="1.6" />{{ r.rating }}</span>
                    </p>
                    <p class="m-0 text-[13px] text-[var(--text-faint)]">{{ frDate(r.created_at, { month: 'long', year: 'numeric' }) }}</p>
                    <p v-if="r.comment" class="mb-0 mt-2 text-[15px] leading-[1.6] text-[var(--text-secondary)]">{{ r.comment }}</p>
                  </div>
                </li>
              </ul>
              <button v-if="!allReviews && totalReviews > REVIEW_PREVIEW" type="button" class="text-[15px] font-bold text-green-700 hover:underline" @click="allReviews = true">Voir les {{ totalReviews }} avis</button>
            </template>
          </section>
        </div>

        <aside class="flex flex-col gap-4 lg:sticky lg:top-[160px]">
          <div class="rounded-card bg-white p-5.5 shadow-soft">
            <h2 class="m-0 flex items-center gap-2 font-display text-[19px] font-extrabold tracking-[-.02em]"><ShieldCheck class="h-5 w-5 text-green-700" :stroke-width="1.9" />Ce qu’Ekaaro contrôle</h2>
            <p class="mb-0 mt-2.5 text-[15px] leading-[1.55] text-[var(--text-secondary)]">{{ storefront.profile.is_verified ? 'L’équipe a vu la pièce d’identité de cette personne.' : 'La pièce d’identité de ce compte n’est pas encore vérifiée.' }}</p>
            <p class="mb-0 mt-2 text-[15px] leading-[1.55] text-[var(--text-secondary)]">En location, la caution est gardée par Ekaaro pendant tout le bail.</p>
          </div>
          <div v-if="places.length" class="rounded-card bg-white p-5.5 shadow-soft">
            <h2 class="m-0 font-display text-[19px] font-extrabold tracking-[-.02em]">Ses quartiers</h2>
            <ul class="m-0 mt-2 list-none p-0">
              <li v-for="pl in places" :key="pl.name" class="flex items-center justify-between gap-3 border-b border-sand-200 py-2.5 text-[15px] last:border-b-0">
                <span class="flex min-w-0 items-center gap-2"><MapPin class="h-4 w-4 flex-none text-clay-500" :stroke-width="1.9" />{{ pl.name }}</span>
                <b class="flex-none text-[var(--text-muted)]">{{ pl.n }}</b>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
