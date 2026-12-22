<script setup lang="ts">
import { ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronLeft, ChevronRight, ClipboardCheck, KeyRound, LayoutGrid, MapPin, Plus, Search, X } from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import { flattenSearchResults, type ListingCard } from '~/utils/propertyListing'
import { classifyRental, mapLimited, modeFromCard, type RentalMode } from '~/utils/rentalMode'
import { normalizeCity, rankCities } from '~/utils/geo'
import { displayName } from '~/utils/displayName'
import { recentCities } from '~/utils/recentActivity'

const { photos, formatFcfaShort } = useProperties()
const searchApi = usePropertySearchApi()
const refData = useReferenceData()
const favorites = usePropertyFavorites()
/** Sans compte : fenêtre de connexion, puis ajout aux favoris. */
const toggleFavorite = useFavoriteToggle()

/* ---- Héros façon Veep : photos réelles inclinées autour du titre (purement décoratif) ---- */
const HERO_PHOTOS = { left: photos[0], leftLow: photos[6], right: photos[2] }

/** Villes du référentiel : raccourcis « Explorer par ville » et fenêtre « Toutes les villes ». */
const cities = ref<{ id: string; name: string }[]>([])

/* ---- Catégories réelles — comptées via GET /property/search?unit_type_id=..., un vrai type de logement par catégorie ---- */
/**
 * Les 6 seules valeurs réelles de GET /ref?type=UNIT_TYPE (vérifié en direct) —
 * "villa"/"duplex" n'existent PAS dans ce référentiel (ce sont des codes
 * PROPERTY_TYPE, un registre différent, pas accepté par le filtre `unit_type_id`
 * de la recherche). Une catégorie avec un code introuvable resterait bloquée à
 * "0 disponible" en permanence, ce qui laisserait croire à une absence réelle
 * plutôt qu'à un filtre mal formé — mieux vaut ne proposer que des catégories
 * dont le code est confirmé exister.
 */
const CATEGORY_DEFS = [
  { code: 'studio', label: 'Studios' },
  { code: 'chambre_salon', label: 'Chambre-salon' },
  { code: '2_chambres_salon', label: '2 Chambres-salon' },
  { code: '3_chambres_salon', label: '3 Chambres-salon' },
  { code: '4_chambres_salon', label: '4 Chambres-salon' },
  { code: 'maison', label: 'Maisons' }
] as const

/**
 * Pas de compte affiché sur les tuiles : le compte serveur (`GET /property/search?unit_type_id=`)
 * ne sait pas filtrer par mode nuit/mois, il contredirait le reste de la page une fois un mode choisi.
 */
interface CategoryTile { code: string; label: string; empty: boolean; unitTypeId: string }
const categories = ref<CategoryTile[]>([])
const categoriesLoading = ref(true)
async function loadCategories() {
  categoriesLoading.value = true
  try {
    const unitTypes = await refData.fetchRef('UNIT_TYPE')
    const results = await Promise.all(CATEGORY_DEFS.map(async def => {
      const entry = unitTypes.find(u => u.code === def.code)
      if (!entry) return { ...def, count: 0 as number | null, unitTypeId: '' }
      try {
        const res = await searchApi.search({ unit_type_id: entry.id, limit: 1 })
        return { ...def, count: res.total as number | null, unitTypeId: entry.id }
      } catch {
        // Compte inconnu (panne ponctuelle) : la tuile reste normale et cliquable, jamais grisée comme « vide ».
        return { ...def, count: null, unitTypeId: entry.id }
      }
    }))
    categories.value = results.map(r => ({
      code: r.code,
      label: r.label,
      empty: r.count === 0,
      unitTypeId: r.unitTypeId
    }))
  } catch {
    // Référentiel indisponible : sans identifiant de type, aucune tuile ne mènerait à une vraie recherche — la section se masque.
    categories.value = []
  } finally {
    categoriesLoading.value = false
  }
}

/** Tuiles pastel façon Veep, une teinte de la palette Ekaaro par catégorie (voir les jetons `tile-*`). */
const TILE_TONES = [
  'bg-tile-green text-tile-green-ink',
  'bg-tile-clay text-tile-clay-ink',
  'bg-tile-sky text-tile-sky-ink',
  'bg-tile-sun text-tile-sun-ink',
  'bg-tile-rose text-tile-rose-ink',
  'bg-tile-sand text-tile-sand-ink'
]

function pickCategory(c: CategoryTile) {
  if (!c.unitTypeId) return
  navigateTo({ path: '/recherche', query: { unit_type_id: c.unitTypeId } })
}

/* ---- Annonces réelles : chargées une fois, puis classées nuit / mois (voir plus bas) ---- */
interface CityGroup { name: string; units: ListingCard[] }
const listingsLoading = ref(true)
/** Recherche ou classement en échec : un bandeau d'erreur, jamais « Aucun logement publié ». */
const listingsError = ref(false)
/**
 * Le classement nuit / mois vient de la recherche (`nightly_price` / `monthly_price`, #13). Sans
 * eux, il coûterait un `GET /units/:id/pricing` par logement : on se limite donc aux 30 annonces
 * les plus récentes, et chaque classement obtenu est gardé pour la session.
 */
const LISTING_LIMIT = 30
const rentalModeCache = useState<Record<string, RentalMode>>('homeRentalModes', () => ({}))
/** Toutes les annonces publiées tiennent dans les 30 chargées : les comptes par ville sont exacts. */
const catalogComplete = ref(false)

async function loadListings() {
  listingsLoading.value = true
  rentalLoading.value = true
  listingsError.value = false
  try {
    const res = await searchApi.search({ limit: LISTING_LIMIT, sort: 'newest' })
    catalogComplete.value = res.total <= LISTING_LIMIT
    const properties = (res.data as PropertySearchResult[]).filter((p): p is PropertySearchResult => !('_virtual' in p))
    await loadRentalModes(flattenSearchResults(properties))
  } catch {
    rentalUnits.value = { nuit: [], mois: [] }
    listingsError.value = true
  } finally {
    listingsLoading.value = false
    rentalLoading.value = false
  }
}

/* ---- Deux façons de louer : à la nuit / au mois — classées sur les vraies grilles tarifaires ---- */
type RentalKey = 'nuit' | 'mois'
/**
 * `swatch` : pastille de couleur du mode dans le sélecteur ; `hint` : ce que le mode veut dire, sous le sélecteur.
 * `noun` / `unit` : nom de l'offre et unité de prix, séparés pour les phrases (« Pas encore de séjour »).
 */
const RENTAL_META: Record<RentalKey, { label: string; noun: string; unit: string; hint: string; suffix: string; swatch: string }> = {
  nuit: {
    label: 'Séjour · à la nuit',
    noun: 'séjour',
    unit: 'à la nuit',
    hint: 'Meublés prêts à vivre, à réserver en ligne, sans bail.',
    suffix: '/ nuit',
    swatch: 'bg-clay-500'
  },
  mois: {
    label: 'Location · au mois',
    noun: 'location',
    unit: 'au mois',
    hint: 'Location classique : bail signé en ligne, caution gardée par Ekaaro.',
    suffix: '/ mois',
    swatch: 'bg-green-800'
  }
}
const RENTAL_KEYS: RentalKey[] = ['nuit', 'mois']
const rentalUnits = ref<Record<RentalKey, ListingCard[]>>({ nuit: [], mois: [] })
const rentalLoading = ref(true)

/**
 * UN seul sélecteur nuit / mois sur la page, sous la barre de recherche (et sous le héros sur
 * mobile) : il filtre les annonces, la recherche, les liens par ville. Avant, le même choix
 * revenait six fois (modale à l'arrivée, pastille flottante qui recouvrait « Rechercher » sur
 * mobile, bloc « l'autre mode », liens doublés par ville…). Le choix est retenu un an en cookie,
 * lu au rendu serveur, pour que la page s'affiche directement dans le bon mode ; la feuille de
 * recherche mobile (LayoutSearchSheet) le lit aussi.
 */
const rentalChoice = useCookie<string | null>('immo_rental_mode', {
  default: () => null,
  sameSite: 'lax',
  maxAge: 60 * 60 * 24 * 365
})
const activeRental = ref<RentalKey>(rentalChoice.value === 'mois' ? 'mois' : 'nuit')
function chooseRental(key: RentalKey) {
  activeRental.value = key
  rentalChoice.value = key
}

/** Sans choix explicite, la recherche montre tous les logements : « à la nuit » n'est que l'onglet ouvert par défaut ici. */
const searchLink = computed(() => ({ path: '/recherche', query: rentalChoice.value ? { mode: activeRental.value } : {} }))

async function loadRentalModes(cards: ListingCard[]) {
  const cache = rentalModeCache.value
  const modes = await mapLimited(cards, 6, async c => {
    const known = cache[c.unitId] ?? modeFromCard(c)
    if (known) return known
    try {
      const mode = classifyRental(await searchApi.fetchPricing(c.unitId), c.price)
      cache[c.unitId] = mode
      return mode
    } catch {
      return null
    }
  })
  // Aucun tarif lisible alors que des annonces existent : c'est une panne, pas une absence de logements.
  if (cards.length && modes.every(m => !m)) throw new Error('pricing unavailable')
  const nuit: ListingCard[] = []
  const mois: ListingCard[] = []
  cards.forEach((c, i) => {
    const m = modes[i]
    if (!m) return
    if (m.nightly !== null) nuit.push({ ...c, price: m.nightly })
    if (m.monthly !== null) mois.push({ ...c, price: m.monthly })
  })
  rentalUnits.value = { nuit: nuit.sort((a, b) => a.price - b.price), mois: mois.sort((a, b) => a.price - b.price) }
  // Aucun logement à la nuit mais des logements au mois, et aucun choix fait : la page s'ouvre au mois plutôt que vide.
  if (!nuit.length && mois.length && !rentalChoice.value) activeRental.value = 'mois'
}

/**
 * Sections par ville filtrées sur le mode choisi : un visiteur qui a choisi « À la nuit » ne voit
 * que des logements réservables à la nuit, au prix de la nuit. Un logement proposé dans les deux
 * modes apparaît dans les deux.
 */
const cityGroups = computed<CityGroup[]>(() => {
  const units = rentalUnits.value[activeRental.value]
  const names = [...new Set(units.map(u => u.cityName).filter(Boolean))]
  const rank = recentCityRank.value
  return names
    .map(name => ({ name, units: units.filter(u => u.cityName === name) }))
    .sort((a, b) => (rank(a.name) - rank(b.name)) || b.units.length - a.units.length)
    .slice(0, 4)
})

/**
 * Connecté : les villes de sa dernière recherche et des logements qu'il a ouverts passent en
 * premier (audit Airbnb F7). Activité lue sur l'appareil par `HomeResumeActivity`.
 */
const recent = useRecentActivity()
const recentCityRank = computed(() => {
  const order = recentCities(recent.data.value).map(normalizeCity)
  return (name: string) => {
    const i = order.indexOf(normalizeCity(name))
    return i === -1 ? order.length : i
  }
})

async function loadCities() {
  try {
    cities.value = await refData.fetchCities()
  } catch {
    // Sans référentiel : le menu « Ville » garde « Toutes », les raccourcis par ville se masquent.
    cities.value = []
  }
}

onMounted(() => {
  loadCities()
  loadCategories()
  loadListings()
  favorites.ensureLoaded()
})

const cityRails = ref<(HTMLElement | null)[]>([])
function setCityRail(index: number, el: unknown) {
  cityRails.value[index] = el as HTMLElement | null
}
function scrollCity(index: number, dir: 1 | -1) {
  cityRails.value[index]?.scrollBy({ left: dir * 596, behavior: 'smooth' })
}
function stackPhoto(group: CityGroup, index: 0 | 1) {
  return (group.units[index] ?? group.units[0])?.photoUrl ?? null
}

/** « Tout afficher » d'une ville : les mêmes logements que la rangée, donc dans le mode choisi. */
function seeAllCity(name: string) {
  navigateTo(cityLink(name))
}
/** Le mode suit jusqu'à la fiche : un logement proposé dans les deux modes s'y ouvre sur celui de la page. */
function openListing(l: ListingCard) {
  if (l.virtual || !l.propertyId) return
  navigateTo({ path: `/biens/${l.propertyId}`, query: { unit: l.unitId, mode: activeRental.value } })
}
async function onFavorite(l: ListingCard) {
  if (!l.propertyId) return
  await toggleFavorite(l.propertyId)
}

/*
 * ---- Explorer par ville — suit le mode choisi pour la page : UN lien par ville, vers la
 * recherche de cette ville dans ce mode (plus de second lien vers l'autre mode). Chaque carte
 * dit ce qu'on trouvera en cliquant : nombre de logements et prix de départ, tirés des annonces
 * chargées plus haut. Une ville sans annonce n'envoie pas sur une recherche vide : elle propose
 * aux propriétaires d'y publier.
 */
interface CityStats { count: number; from: number }
const cityStats = computed(() => {
  const stats = new Map<string, CityStats>()
  for (const u of rentalUnits.value[activeRental.value]) {
    const k = normalizeCity(u.cityName)
    const s = stats.get(k) ?? { count: 0, from: 0 }
    stats.set(k, { count: s.count + 1, from: u.price > 0 && (!s.from || u.price < s.from) ? u.price : s.from })
  }
  return (name: string): CityStats => stats.get(normalizeCity(name)) ?? { count: 0, from: 0 }
})
const exploreCities = computed(() => rankCities(cities.value, rentalUnits.value[activeRental.value].map(u => u.cityName).filter(Boolean)).slice(0, 6))
/** Le nombre et « pas encore d'annonce » ne sont sûrs que si toutes les annonces publiées ont été chargées. */
const statsReliable = computed(() => catalogComplete.value && !listingsError.value)
/** Recherche d'une ville dans le mode de la page — le nom brut est gardé pour le filtre de l'API. */
function cityLink(city: string) {
  return { path: '/recherche', query: { city, mode: activeRental.value } }
}
function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`
}
/** Nom de l'offre du mode choisi, pour les phrases (« séjour », « location »). */
const modeNoun = computed(() => RENTAL_META[activeRental.value].noun)
const allCitiesOpen = ref(false)
const citySearch = ref('')
const cityLetters = computed(() => {
  const q = normalizeCity(citySearch.value)
  const groups = new Map<string, { id: string; name: string }[]>()
  for (const c of [...cities.value].sort((a, b) => a.name.localeCompare(b.name, 'fr'))) {
    const k = normalizeCity(c.name)
    if (q && !k.includes(q)) continue
    const letter = k.charAt(0).toUpperCase()
    groups.set(letter, [...(groups.get(letter) ?? []), c])
  }
  return [...groups].map(([letter, list]) => ({ letter, cities: list }))
})
function openAllCities() {
  citySearch.value = ''
  allCitiesOpen.value = true
}

/* ---- Confiance (contenu éditorial, aligné sur ce que l'application fait réellement) ---- */
/**
 * « Sans Ekaaro / Avec Ekaaro » : ce qu'on craint en louant, face à ce qu'Ekaaro fait. La colonne « Avec »
 * ne promet rien que l'application ne fasse : la caution est gardée pendant le bail (sa restitution
 * n'est pas encore gérée en ligne, #57), l'état des lieux est signé dans l'application, les paiements
 * passent par Mobile Money, et un propriétaire ne publie qu'une fois son identité vérifiée.
 */
const COMPARE_ROWS = [
  {
    without: { title: 'Caution remise de main à main', text: 'Rien ne garantit de la revoir à la fin du bail.' },
    with: { title: 'Caution gardée par Ekaaro', text: 'Versée à Ekaaro, pas au propriétaire : personne n’y touche pendant le bail.' }
  },
  {
    without: { title: 'Pas d’état des lieux écrit', text: 'À la sortie, c’est votre parole contre la sienne.' },
    with: { title: 'État des lieux signé', text: 'Pièce par pièce, photos à l’appui, signé des deux côtés dans l’application.' }
  },
  {
    without: { title: 'Loyer payé en espèces', text: 'Sans reçu, impossible de prouver ce qui a été payé.' },
    with: { title: 'Mobile Money suivi', text: 'MTN et Moov acceptés ; chaque paiement laisse une trace des deux côtés.' }
  },
  {
    without: { title: 'Annonce sans vérification', text: 'Vous ne savez pas vraiment à qui vous avez affaire.' },
    with: { title: 'Propriétaires vérifiés', text: 'L’équipe Ekaaro contrôle leur identité avant qu’ils puissent publier.' }
  }
]

/* Trois étapes, de la recherche aux clés (pendant du « Trois minutes, de l'envie au billet » de Veep). */
const STEPS = [
  { tone: 'bg-tile-clay text-tile-clay-ink', title: 'Cherchez', text: 'Par ville, quartier et budget, à la nuit ou au mois. Les propriétaires sont vérifiés avant de publier.' },
  { tone: 'bg-tile-green text-tile-green-ink', title: 'Réservez ou candidatez', text: 'Un séjour se réserve et se paie en ligne. Pour une location, demandez une visite ou envoyez votre candidature.' },
  { tone: 'bg-tile-sky text-tile-sky-ink', title: 'Emménagez serein', text: 'Bail signé dans l’application, caution gardée par Ekaaro, état des lieux signé par vous et le propriétaire.' }
]

const LANDLORD_POINTS = ['Publiez votre bien', 'Loyers encaissés par Mobile Money', 'Caution gardée par Ekaaro pendant le bail']
</script>

<template>
  <!--
    Accueil sur le modèle de Veep : héros centré entouré de photos inclinées, tuiles pastel par type
    de logement, annonces avec puces nuit / mois, section sombre « Pourquoi Ekaaro », trois étapes, bloc
    propriétaires. Colonne flexible : sur mobile (< md), les annonces passent juste sous le héros
    (`max-md:order-*` sur les catégories et la fin de page), pour qu'elles se voient dès le premier
    écran. Sur ordinateur, l'ordre du document est l'ordre affiché.
  -->
  <div class="flex animate-[im-fade_.35s_ease_backwards] flex-col">
    <div>
      <section class="relative overflow-hidden">
        <!-- Formes douces en fond, comme les vagues pastel de Veep -->
        <div class="pointer-events-none absolute -left-40 top-10 hidden h-[560px] w-[420px] rotate-[18deg] rounded-[200px] bg-green-50 md:block" aria-hidden="true" />
        <div class="pointer-events-none absolute -bottom-40 -right-24 hidden h-[420px] w-[420px] rounded-full bg-clay-50 md:block" aria-hidden="true" />

        <div class="relative mx-auto max-w-[1240px] px-[26px] pb-8 pt-7 md:pb-24 md:pt-20 xl:min-h-[560px]">
          <!-- Photos inclinées autour du titre (à partir de 1280 px : en dessous, elles recouvriraient le titre) -->
          <div class="pointer-events-none absolute inset-0 hidden xl:block" aria-hidden="true">
            <div class="absolute left-[26px] top-14 -rotate-[6deg]">
              <div class="h-[196px] w-[252px] rounded-[26px] border-[5px] border-white shadow-lift" :style="{ background: HERO_PHOTOS.left, backgroundSize: 'cover', backgroundPosition: 'center' }" />
              <span class="absolute -bottom-3 left-2 rotate-[4deg] rounded-pill bg-clay-100 px-3.5 py-1.5 text-[13px] font-bold text-clay-700 shadow-soft">Caution gardée</span>
            </div>
            <div class="absolute left-[70px] top-[318px] rotate-[5deg]">
              <div class="h-[168px] w-[190px] rounded-[26px] border-[5px] border-white shadow-lift" :style="{ background: HERO_PHOTOS.leftLow, backgroundSize: 'cover', backgroundPosition: 'center' }" />
              <span class="absolute -right-4 -top-4 grid h-12 w-12 place-items-center rounded-full bg-green-700 text-white shadow-lift"><BadgeCheck class="h-6 w-6" :stroke-width="2" /></span>
              <span class="absolute -bottom-3 left-5 -rotate-[3deg] rounded-pill bg-green-950 px-3.5 py-1.5 text-[13px] font-bold text-white shadow-soft">Propriétaires vérifiés</span>
            </div>
            <div class="absolute right-[26px] top-12 rotate-[4deg]">
              <div class="h-[196px] w-[252px] rounded-[26px] border-[5px] border-white shadow-lift" :style="{ background: HERO_PHOTOS.right, backgroundSize: 'cover', backgroundPosition: 'center' }" />
              <span class="absolute -left-4 -top-4 grid h-12 w-12 place-items-center rounded-full bg-clay-500 text-white shadow-lift"><KeyRound class="h-6 w-6" :stroke-width="2" /></span>
            </div>
            <div class="absolute right-[60px] top-[318px] -rotate-[4deg] rounded-[22px] bg-white p-4 shadow-lift">
              <div class="flex items-center gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-xl bg-tile-sun text-tile-sun-ink"><ClipboardCheck class="h-5 w-5" :stroke-width="2" /></span>
                <span>
                  <span class="block text-[14.5px] font-bold text-[var(--text-primary)]">État des lieux</span>
                  <span class="block text-[13px] text-[var(--text-muted)]">signé des deux côtés</span>
                </span>
              </div>
              <div class="mt-3 flex items-center gap-2">
                <span class="h-1.5 w-16 rounded-pill bg-green-100" />
                <span class="grid h-5 w-5 place-items-center rounded-full bg-green-600 text-white"><Check class="h-3 w-3" :stroke-width="3" /></span>
                <span class="h-1.5 w-16 rounded-pill bg-green-100" />
                <span class="grid h-5 w-5 place-items-center rounded-full bg-green-600 text-white"><Check class="h-3 w-3" :stroke-width="3" /></span>
              </div>
              <span class="absolute -bottom-3 left-6 rotate-[3deg] rounded-pill bg-green-950 px-3.5 py-1.5 text-[13px] font-bold text-white shadow-soft">Sans surprise</span>
            </div>
          </div>

          <div class="relative mx-auto max-w-[640px] text-center">
            <h1 v-reveal="{ y: 32, duration: .9 }" class="m-0 text-balance font-display text-[36px] font-extrabold leading-[1.04] tracking-[-.04em] text-[var(--text-primary)] md:text-[64px]">
              Louez <span class="text-green-600">en toute confiance</span> au Bénin
            </h1>
            <p v-reveal="{ y: 24, delay: .12, duration: .9 }" class="mx-auto mb-0 mt-4 max-w-[500px] text-pretty text-[16px] leading-[1.6] text-[var(--text-secondary)] md:mt-5 md:text-[17.5px]">
              Studios, chambres-salon et maisons, à la nuit ou au mois. Caution gardée par Ekaaro, état des lieux signé des deux côtés.
            </p>
            <div v-reveal="{ y: 18, delay: .2, duration: .9 }" class="mt-6 flex flex-wrap items-center justify-center gap-3 md:mt-8">
              <NuxtLink
                :to="searchLink"
                class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]"
              ><Search class="h-[18px] w-[18px]" :stroke-width="2.2" />Trouver un logement</NuxtLink>
              <NuxtLink
                to="/louer"
                class="hidden items-center rounded-pill border sm:inline-flex border-[var(--border-default)] bg-white px-7 py-3.5 text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:border-green-600 hover:text-green-700"
              >Publier mon bien</NuxtLink>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Connecté : « Bon retour » — loyer à payer, dernière recherche, logements vus (audit Airbnb F7) -->
    <HomeResumeActivity />

    <!-- Catégories — tuiles pastel façon Veep, une par type de logement (après les annonces sur mobile) -->
    <div class="max-md:order-1">
      <section v-reveal v-if="categoriesLoading || categories.length" class="mx-auto max-w-[1240px] px-[26px] pt-12 md:pt-10">
        <h2 class="mb-6 mt-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[34px]">Trouvez le lieu <span class="text-green-600">qui vous correspond</span></h2>
        <div class="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          <template v-if="categoriesLoading">
            <DataSkeletonCard v-for="i in 7" :key="i" :height="170" :lines="0" />
          </template>
          <template v-else>
            <button
              v-for="(c, i) in categories"
              :key="c.code"
              type="button"
              class="group relative flex h-[170px] flex-col items-start justify-start overflow-hidden rounded-card p-4 text-left transition-transform duration-[var(--duration-base)] hover:-translate-y-1"
              :class="[TILE_TONES[i % TILE_TONES.length], c.empty ? 'opacity-75' : '']"
              @click="pickCategory(c)"
            >
              <span class="block text-[11px] font-extrabold uppercase tracking-[.07em] opacity-75">{{ c.empty ? 'Aucune annonce' : 'À louer' }}</span>
              <span class="mt-1 block font-display text-[18px] font-extrabold leading-[1.12] tracking-[-.02em]">{{ c.label }}</span>
              <span class="absolute bottom-4 left-4 grid h-8 w-8 place-items-center rounded-full bg-white shadow-soft transition-transform group-hover:translate-x-0.5"><ArrowRight class="h-4 w-4" :stroke-width="2.2" /></span>
              <SearchCategoryIcon :code="c.code" class="pointer-events-none absolute -bottom-2 -right-2 h-[80px] w-[80px] -rotate-[8deg] opacity-90" aria-hidden="true" />
            </button>
            <NuxtLink
              to="/recherche"
              class="flex h-[170px] flex-col items-center justify-center gap-1.5 rounded-card border-2 border-[var(--border-subtle)] bg-white text-center transition-[transform,border-color] duration-[var(--duration-base)] hover:-translate-y-1 hover:border-green-600"
            >
              <LayoutGrid class="h-6 w-6 text-[var(--text-primary)]" :stroke-width="1.9" />
              <span class="mt-1 font-display text-[15px] font-extrabold uppercase tracking-[.02em] text-[var(--text-primary)]">Tout voir</span>
              <span class="inline-flex items-center gap-1 text-[13px] font-bold text-green-700">Tous les logements<ArrowRight class="h-3.5 w-3.5" :stroke-width="2.2" /></span>
            </NuxtLink>
          </template>
        </div>
      </section>
    </div>

    <!-- Annonces du mode choisi, par ville — le seul sélecteur nuit / mois de la page est ici, en puces façon Veep -->
    <div>
      <section class="mx-auto max-w-[1240px] px-[26px] pt-10 md:pt-16">
        <div class="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 class="m-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[34px]">
              Logements <span class="text-green-600">{{ RENTAL_META[activeRental].unit }}</span>
            </h2>
            <p class="mb-0 mt-1.5 text-[15px] text-[var(--text-muted)]">{{ RENTAL_META[activeRental].hint }}</p>
          </div>
          <div class="flex gap-2" role="radiogroup" aria-label="Séjour ou location">
            <button
              v-for="key in RENTAL_KEYS"
              :key="key"
              type="button"
              role="radio"
              :aria-checked="activeRental === key"
              class="whitespace-nowrap rounded-pill border px-4 py-2.5 text-[14px] font-bold transition-colors duration-[var(--duration-base)]"
              :class="activeRental === key ? 'border-green-900 bg-green-900 text-white' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)] hover:border-green-600 hover:text-green-700'"
              @click="chooseRental(key)"
            >{{ RENTAL_META[key].label }}</button>
          </div>
        </div>

        <!-- Erreur, ou aucun logement dans le mode choisi -->
        <template v-if="!rentalLoading && (listingsError || !rentalUnits[activeRental].length)">
          <FeedbackAlertBanner v-if="listingsError" tone="danger">
            Impossible de charger les logements pour le moment.
            <button type="button" class="ml-2 font-bold underline" @click="loadListings">Réessayer</button>
          </FeedbackAlertBanner>
          <div v-else class="rounded-card border-2 border-dashed border-[var(--border-default)] bg-white px-5 py-10 text-center">
            <span class="mx-auto grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><Search class="h-5 w-5" :stroke-width="1.9" /></span>
            <p class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Aucune annonce de {{ modeNoun }} parmi les plus récentes.</p>
            <NuxtLink :to="searchLink" class="mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-green-700">Chercher dans toutes les annonces<ArrowRight class="h-4 w-4" :stroke-width="1.9" /></NuxtLink>
          </div>
        </template>

        <!-- Squelette pendant le chargement -->
        <div v-if="listingsLoading || rentalLoading" class="flex gap-5 overflow-x-auto pb-2">
          <div v-for="i in 4" :key="i" class="w-[280px] flex-none">
            <DataSkeletonCard :height="200" />
          </div>
        </div>

        <div v-for="(group, gi) in (rentalLoading ? [] : cityGroups)" :key="`${activeRental}-${group.name}`" v-reveal :class="gi ? 'pt-8' : ''">
          <div class="mb-4 flex items-center justify-between">
            <NuxtLink :to="cityLink(group.name)" class="group flex min-w-0 items-center gap-2.5" :aria-label="`Toutes les annonces de ${modeNoun} à ${displayName(group.name)}`">
              <h3 class="m-0 truncate font-display text-[21px] font-bold tracking-[-.025em]">{{ displayName(group.name) }}</h3>
              <span class="grid h-7 w-7 flex-none place-items-center rounded-pill bg-white text-sand-900 shadow-soft transition-colors group-hover:bg-green-700 group-hover:text-white"><ArrowRight class="h-3.5 w-3.5" :stroke-width="2.2" /></span>
            </NuxtLink>
            <div class="hidden gap-2 sm:flex">
              <button type="button" class="grid h-10 w-10 place-items-center rounded-pill border border-[var(--border-default)] bg-white text-sand-900 transition-colors hover:border-green-600" aria-label="Précédents" @click="scrollCity(gi, -1)"><ChevronLeft class="h-4 w-4" :stroke-width="2" /></button>
              <button type="button" class="grid h-10 w-10 place-items-center rounded-pill border border-[var(--border-default)] bg-white text-sand-900 transition-colors hover:border-green-600" aria-label="Suivants" @click="scrollCity(gi, 1)"><ChevronRight class="h-4 w-4" :stroke-width="2" /></button>
            </div>
          </div>
          <!-- Marges négatives : l'ombre des cartes n'est pas coupée par le défilement horizontal. -->
          <div :ref="(el) => setCityRail(gi, el)" class="-mx-3 -my-3 flex gap-5 overflow-x-auto px-3 py-3" style="scrollbar-width: none">
            <div v-for="u in group.units" :key="u.unitId" class="w-[280px] flex-none">
              <SearchPropertyCard
                :listing="u"
                :price-suffix="RENTAL_META[activeRental].suffix"
                :favorite="u.propertyId ? favorites.isFavoriteProperty(u.propertyId) : false"
                @open="openListing(u)"
                @favorite="onFavorite(u)"
              />
            </div>
            <button
              type="button"
              class="flex min-h-[300px] w-[200px] flex-none flex-col items-center justify-center gap-3.5 rounded-card border-2 border-[var(--border-subtle)] bg-white transition-[border-color,transform] duration-[var(--duration-base)] hover:-translate-y-1 hover:border-green-600"
              @click="seeAllCity(group.name)"
            >
              <div class="relative h-[52px] w-16">
                <div class="absolute left-2 top-0 h-11 w-11 rotate-[-8deg] rounded-[10px] bg-sand-200 bg-cover bg-center shadow-[0_2px_6px_rgba(0,0,0,.14)]" :style="stackPhoto(group, 0) ? { backgroundImage: `url(${stackPhoto(group, 0)})` } : {}" />
                <div class="absolute left-4 top-1.5 h-11 w-11 rotate-[7deg] rounded-[10px] bg-sand-200 bg-cover bg-center shadow-[0_2px_6px_rgba(0,0,0,.14)]" :style="stackPhoto(group, 1) ? { backgroundImage: `url(${stackPhoto(group, 1)})` } : {}" />
              </div>
              <span class="text-[15px] font-bold text-sand-900">Tout afficher</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <div class="max-md:order-2">
      <!-- Explorer par ville : un lien par ville, dans le mode de la page -->
      <section v-reveal v-if="cities.length" class="mx-auto max-w-[1240px] px-[26px] pt-14 md:pt-20">
        <div class="mb-6">
          <h2 class="m-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[34px]">Explorer <span class="text-green-600">par ville</span></h2>
          <p class="mb-0 mt-1.5 text-[15px] leading-[1.5] text-[var(--text-muted)]">
            Logements proposés en {{ modeNoun }}, {{ RENTAL_META[activeRental].unit }}.
          </p>
        </div>
        <div v-if="rentalLoading" class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="i in 6" :key="i" :class="{ 'max-sm:hidden': i > 4 }" class="h-[84px] animate-[im-pulse_1.6s_ease-in-out_infinite] rounded-card bg-sand-100" />
        </div>
        <div v-else class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <template v-for="(c, i) in exploreCities" :key="`${activeRental}-${c.id}`">
            <!-- Aucune annonce dans ce mode (compte sûr) : pas de lien vers une recherche vide -->
            <div
              v-if="statsReliable && !cityStats(c.name).count"
              :class="{ 'max-sm:hidden': i >= 4 }"
              class="flex items-center gap-4 rounded-card border-2 border-dashed border-[var(--border-default)] p-4"
            >
              <span class="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-sand-100 text-[var(--text-faint)]">
                <MapPin class="h-5 w-5" :stroke-width="1.9" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[16px] font-bold text-[var(--text-secondary)]">{{ displayName(c.name) }}</span>
                <span class="mt-0.5 block truncate text-[14px] text-[var(--text-muted)]">
                  Pas encore de {{ modeNoun }} · <NuxtLink to="/louer" class="font-semibold text-green-700 hover:underline">Publier ici</NuxtLink>
                </span>
              </span>
            </div>
            <NuxtLink
              v-else
              :to="cityLink(c.name)"
              :class="{ 'max-sm:hidden': i >= 4 }"
              class="group flex items-center gap-4 rounded-card bg-white p-4 shadow-soft transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-0.5 hover:shadow-lift"
            >
              <span class="grid h-12 w-12 flex-none place-items-center rounded-2xl" :class="TILE_TONES[i % TILE_TONES.length]">
                <MapPin class="h-5 w-5" :stroke-width="2" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[16px] font-bold text-[var(--text-primary)]">{{ displayName(c.name) }}</span>
                <span class="mt-0.5 block text-[14px] leading-[1.4] text-[var(--text-muted)]">
                  {{ statsReliable ? plural(cityStats(c.name).count, 'logement') : 'Voir les logements' }}<template v-if="cityStats(c.name).from"> · dès <strong class="font-bold text-[var(--text-primary)]">{{ formatFcfaShort(cityStats(c.name).from) }}</strong> {{ RENTAL_META[activeRental].suffix }}</template>
                </span>
              </span>
              <span class="grid h-9 w-9 flex-none place-items-center rounded-pill bg-sand-100 text-[var(--text-secondary)] transition-colors group-hover:bg-green-700 group-hover:text-white">
                <ArrowRight class="h-4 w-4" :stroke-width="2" />
              </span>
            </NuxtLink>
          </template>
        </div>
        <button
          v-if="cities.length > exploreCities.length"
          type="button"
          class="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-pill border border-[var(--border-default)] bg-white px-5 py-3 text-[15px] font-bold text-[var(--text-primary)] transition-colors hover:border-green-600 hover:text-green-700"
          @click="openAllCities"
        >
          <MapPin class="h-4 w-4" :stroke-width="2" />Toutes les villes ({{ cities.length }})
        </button>
      </section>

      <CoreModal :open="allCitiesOpen" title="Toutes les villes" width="720px" @close="allCitiesOpen = false">
        <p class="mb-3 mt-0 text-[15px] text-[var(--text-muted)]">Logements proposés en {{ modeNoun }}, dans les {{ cities.length }} communes du Bénin.</p>
        <label class="sticky top-0 z-10 -mx-1 flex items-center gap-2.5 rounded-pill border border-[var(--border-default)] bg-white px-4 py-3 focus-within:border-green-600">
          <Search class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="2" />
          <input v-model="citySearch" type="search" placeholder="Rechercher une ville…" aria-label="Rechercher une ville" class="w-full min-w-0 border-0 bg-transparent text-[16px] font-semibold text-[var(--text-primary)] outline-none">
        </label>
        <p v-if="!cityLetters.length" class="mb-1 mt-6 text-center text-[15px] text-[var(--text-muted)]">Aucune ville ne correspond à «&nbsp;{{ citySearch }}&nbsp;».</p>
        <div v-for="g in cityLetters" :key="g.letter" class="mt-4">
          <p class="m-0 mb-1.5 text-[13px] font-bold uppercase tracking-label text-[var(--text-faint)]">{{ g.letter }}</p>
          <div class="grid grid-cols-2 gap-1 sm:grid-cols-3">
            <NuxtLink
              v-for="c in g.cities"
              :key="c.id"
              :to="cityLink(c.name)"
              :class="statsReliable && !cityStats(c.name).count ? 'text-[var(--text-faint)]' : 'text-[var(--text-secondary)]'"
              class="flex min-w-0 items-center gap-1.5 rounded-md px-2.5 py-2 text-[15px] font-semibold hover:bg-green-50 hover:text-green-700"
              @click="allCitiesOpen = false"
            >
              <span class="truncate">{{ displayName(c.name) }}</span>
              <span v-if="statsReliable && cityStats(c.name).count" class="flex-none rounded-pill bg-green-50 px-1.5 text-[13px] font-bold text-green-700">{{ cityStats(c.name).count }}</span>
            </NuxtLink>
          </div>
        </div>
      </CoreModal>

      <!--
        Pourquoi Ekaaro : ce qu'on craint en louant (« Sans Ekaaro ») face à ce qu'Ekaaro change (« Avec Ekaaro »).
        Sur grand écran, les deux colonnes partagent leurs lignes (sous-grille) : chaque crainte est en face
        de sa réponse, quelle que soit la longueur des textes. Sur mobile, les deux cartes s'empilent.
      -->
      <section v-reveal class="relative mt-16 overflow-hidden bg-green-950 py-14 md:mt-24 md:py-24">
        <div class="pointer-events-none absolute -left-48 -top-56 h-[620px] w-[620px] rounded-full border-[80px] border-white/[.035]" aria-hidden="true" />
        <div class="relative mx-auto max-w-[1120px] px-[26px]">
          <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p class="m-0 text-[13px] font-extrabold uppercase tracking-[.08em] text-clay-300">Pourquoi Ekaaro</p>
              <h2 class="mb-0 mt-3 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-.035em] text-white md:text-[42px]">Louer, sans la peur<br>de se faire avoir.</h2>
            </div>
            <p class="m-0 max-w-[340px] text-[15.5px] leading-[1.55] text-white/60 md:text-right">Ce qui inquiète quand on loue, et ce qu'Ekaaro change pour vous.</p>
          </div>

          <div class="mt-9 grid gap-4 md:mt-12 md:grid-cols-2 md:grid-rows-[auto_repeat(4,auto)] md:gap-x-5 md:gap-y-0">
            <!-- Sans Ekaaro -->
            <div class="rounded-card bg-white/[.05] p-6 ring-1 ring-inset ring-white/10 md:row-span-5 md:grid md:grid-rows-subgrid md:p-8">
              <h3 class="m-0 flex items-center gap-2.5 text-[13px] font-extrabold uppercase tracking-[.08em] text-white/55">
                <span class="grid h-7 w-7 place-items-center rounded-pill bg-white/10 text-[#f3b9a8]"><X class="h-4 w-4" :stroke-width="2.4" /></span>Sans Ekaaro
              </h3>
              <div v-for="(r, i) in COMPARE_ROWS" :key="r.without.title" class="flex gap-3.5 pt-5" :class="i ? 'mt-5 border-t border-white/10' : 'mt-1'">
                <X class="mt-1 h-[18px] w-[18px] flex-none text-[#f3b9a8]" :stroke-width="2.2" aria-hidden="true" />
                <div>
                  <p class="m-0 text-[16.5px] font-bold text-white/85">{{ r.without.title }}</p>
                  <p class="mb-0 mt-1 text-[14.5px] leading-[1.5] text-white/55">{{ r.without.text }}</p>
                </div>
              </div>
            </div>

            <!-- Avec Ekaaro -->
            <div class="rounded-card bg-tile-green p-6 text-tile-green-ink shadow-lift md:row-span-5 md:grid md:grid-rows-subgrid md:p-8">
              <h3 class="m-0 flex items-center gap-2.5 text-[13px] font-extrabold uppercase tracking-[.08em] text-green-700">
                <img src="/images/logo.png" alt="" class="h-7 w-7 rounded-lg" width="28" height="28">Avec Ekaaro
              </h3>
              <div v-for="(r, i) in COMPARE_ROWS" :key="r.with.title" class="flex gap-3.5 pt-5" :class="i ? 'mt-5 border-t border-green-700/15' : 'mt-1'">
                <span class="mt-0.5 grid h-[22px] w-[22px] flex-none place-items-center rounded-pill bg-green-700 text-white" aria-hidden="true"><Check class="h-3.5 w-3.5" :stroke-width="3" /></span>
                <div>
                  <p class="m-0 font-display text-[18px] font-extrabold tracking-[-.02em]">{{ r.with.title }}</p>
                  <p class="mb-0 mt-1 text-[14.5px] font-semibold leading-[1.5] opacity-80">{{ r.with.text }}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="mt-9 flex justify-center md:mt-12">
            <NuxtLink
              :to="searchLink"
              class="inline-flex items-center gap-3 rounded-pill bg-clay-100 py-1.5 pl-6 pr-1.5 text-[16px] font-bold text-green-950 transition-colors hover:bg-[#f9e6c4]"
            >
              Trouver un logement
              <span class="grid h-10 w-10 place-items-center rounded-pill bg-clay-500 text-white" aria-hidden="true"><ArrowUpRight class="h-5 w-5" :stroke-width="2.2" /></span>
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- Trois étapes, de la recherche aux clés -->
      <section v-reveal class="mx-auto max-w-[1120px] px-[26px] pt-16 md:pt-24">
        <h2 class="m-0 text-center font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[34px]">Trois étapes, <span class="text-green-600">de la recherche aux clés</span></h2>
        <ol class="m-0 mt-10 grid list-none grid-cols-1 gap-9 p-0 md:mt-12 md:grid-cols-3 md:gap-12">
          <li v-for="(step, i) in STEPS" :key="step.title" class="relative">
            <span class="grid h-11 w-11 place-items-center rounded-full font-display text-[16px] font-extrabold" :class="step.tone">{{ i + 1 }}</span>
            <!-- Trait pointillé vers l'étape suivante -->
            <svg v-if="i < STEPS.length - 1" class="absolute left-[64px] top-[6px] hidden h-8 w-[calc(100%-40px)] md:block" viewBox="0 0 200 32" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 22 C 60 -4, 140 -4, 200 22" fill="none" stroke="var(--color-sand-400)" stroke-width="1.6" stroke-dasharray="5 6" vector-effect="non-scaling-stroke" />
            </svg>
            <h3 class="mb-0 mt-5 font-display text-[21px] font-bold tracking-[-.025em]">{{ step.title }}</h3>
            <p class="mb-0 mt-2 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ step.text }}</p>
          </li>
        </ol>
      </section>

      <!-- Propriétaires : bloc pêche, illustration à gauche, appel à l'action à droite (comme « Vous avez un lieu ? » de Veep) -->
      <section v-reveal class="mx-auto max-w-[1240px] px-[26px] pt-16 md:pt-24">
        <div class="grid items-center overflow-hidden rounded-[32px] bg-clay-50 lg:grid-cols-[1fr_1.15fr]">
          <div class="relative hidden h-[360px] md:block" aria-hidden="true">
            <div class="absolute left-[12%] top-12 -rotate-[7deg]">
              <div class="h-[230px] w-[200px] rounded-[26px] border-[5px] border-white shadow-lift" :style="{ background: HERO_PHOTOS.right, backgroundSize: 'cover', backgroundPosition: 'center' }" />
              <span class="absolute -top-3 left-5 rotate-[4deg] rounded-pill bg-green-700 px-3 py-1 text-[12.5px] font-bold text-white shadow-soft">Publiée</span>
            </div>
            <div class="absolute left-[44%] top-24 w-[230px] rotate-[4deg] rounded-[22px] bg-white p-4 shadow-lift">
              <p class="m-0 text-[11px] font-extrabold uppercase tracking-[.07em] text-[var(--text-faint)]">Nouveau logement</p>
              <div class="mt-3 space-y-2.5">
                <div class="h-2.5 w-[85%] rounded-pill bg-sand-200" />
                <div class="h-2.5 w-[60%] rounded-pill bg-sand-200" />
                <div class="flex gap-2"><div class="h-9 flex-1 rounded-xl bg-tile-green" /><div class="h-9 flex-1 rounded-xl bg-tile-sun" /><div class="h-9 flex-1 rounded-xl bg-tile-sky" /></div>
              </div>
              <span class="mt-3.5 flex items-center justify-center gap-1.5 rounded-pill bg-green-950 py-2 text-[12.5px] font-bold text-white"><Plus class="h-3.5 w-3.5" :stroke-width="2.6" />Ajouter un logement</span>
            </div>
          </div>
          <div class="p-7 sm:p-10 lg:py-14 lg:pl-4 lg:pr-14">
            <p class="m-0 text-[13px] font-extrabold uppercase tracking-[.08em] text-clay-700">Propriétaires</p>
            <h2 class="mb-0 mt-2.5 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-.035em] text-[var(--text-primary)] md:text-[40px]">Vous avez un bien<br>à louer ?</h2>
            <ul class="m-0 mt-5 flex list-none flex-col gap-2.5 p-0">
              <li v-for="point in LANDLORD_POINTS" :key="point" class="flex items-center gap-2.5 text-[16px] text-[var(--text-secondary)]">
                <span class="grid h-5 w-5 flex-none place-items-center rounded-pill bg-green-700 text-white"><Check class="h-3 w-3" :stroke-width="3" /></span>
                {{ point }}
              </li>
            </ul>
            <div class="mt-7 flex flex-wrap gap-3">
              <NuxtLink to="/louer" class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]">Publier une annonce<ArrowRight class="h-4 w-4" :stroke-width="2.2" /></NuxtLink>
              <NuxtLink to="/contact" class="inline-flex items-center rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:text-green-700">Parler à l’équipe</NuxtLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
