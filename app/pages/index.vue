<script setup lang="ts">
import { ArrowRight, Check, ChevronLeft, ChevronRight, LayoutGrid, MapPin, Plus, Search } from '@lucide/vue'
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
const HERO_PHOTOS = { left: photos[0], right: photos[2] }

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
/** `rest` : la rangée qui réunit les villes trop peu fournies pour avoir la leur. */
interface CityGroup { name: string; units: ListingCard[]; rest?: boolean }
/** En dessous, une ville n'a pas sa rangée : elle serait presque vide. */
const MIN_UNITS_PER_ROW = 3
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
const RENTAL_META: Record<RentalKey, { label: string; choice: string; noun: string; unit: string; hint: string; suffix: string; swatch: string }> = {
  nuit: {
    label: 'Séjour · à la nuit',
    choice: 'Quelques nuits',
    noun: 'séjour',
    unit: 'à la nuit',
    hint: 'À la nuit, meublé : réservation en ligne, sans bail',
    suffix: '/ nuit',
    swatch: 'bg-clay-500'
  },
  mois: {
    label: 'Location · au mois',
    choice: 'Pour y habiter',
    noun: 'location',
    unit: 'au mois',
    hint: 'Au mois, sur candidature, avec bail et caution',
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
  const sorted = names
    .map(name => ({ name, units: units.filter(u => u.cityName === name) }))
    .sort((a, b) => (rank(a.name) - rank(b.name)) || b.units.length - a.units.length)
  const rows: CityGroup[] = sorted.filter(g => g.units.length >= MIN_UNITS_PER_ROW).slice(0, 4)
  const rest = sorted.filter(g => !rows.includes(g)).flatMap(g => g.units).slice(0, 12)
  if (rest.length) rows.push({ name: rows.length ? 'Ailleurs au Bénin' : 'Partout au Bénin', units: rest, rest: true })
  return rows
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

/** Titre et « Tout afficher » d'une rangée : la recherche de la ville, ou tout le mode pour la rangée commune. */
function groupLink(group: CityGroup) {
  return group.rest ? { path: '/recherche', query: { mode: activeRental.value } } : cityLink(group.name)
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
const rankedCities = computed(() => rankCities(cities.value, rentalUnits.value[activeRental.value].map(u => u.cityName).filter(Boolean)))

/** Villes avec des logements dans ce mode : une photo de l'un d'eux chacune, cinq au plus, la plus fournie d'abord. */
const mosaicCities = computed(() => rankedCities.value
  .filter(c => cityStats.value(c.name).count)
  .slice(0, 5)
  .map(c => ({
    ...c,
    ...cityStats.value(c.name),
    photo: rentalUnits.value[activeRental.value].find(u => u.photoUrl && normalizeCity(u.cityName) === normalizeCity(c.name))?.photoUrl ?? null
  })))
/** Les suivantes, sur une seule ligne. */
const otherCities = computed(() => rankedCities.value.filter(c => !cityStats.value(c.name).count).slice(0, 3))

/** Place de chaque tuile selon leur nombre : la première domine, la grille reste pleine de 1 à 5 villes. */
function mosaicSpan(i: number, total: number) {
  // Mobile : deux colonnes, la première en pleine largeur ; une dernière tuile seule prend aussi toute la largeur.
  const mobile = i === 0 || (i === total - 1 && total % 2 === 0) ? 'col-span-2' : ''
  const desktop = total === 1
    ? 'lg:col-span-4 lg:row-span-2'
    : i === 0
      ? 'lg:col-span-2 lg:row-span-2'
      : total === 2
        ? 'lg:col-span-2 lg:row-span-2'
        : total === 3 || (total === 4 && i === 3)
          ? 'lg:col-span-2 lg:row-span-1'
          : 'lg:col-span-1 lg:row-span-1'
  return [mobile, desktop]
}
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
 * « La même question, deux réponses » : la même discussion, chez un inconnu puis avec Ekaaro. Les
 * échanges sont imaginés (la section le dit) ; les réponses « Ekaaro » ne promettent rien que
 * l'application ne fasse : la caution est gardée pendant le bail (sa restitution n'est pas encore gérée
 * en ligne, #57), l'état des lieux est signé dans l'application, les loyers passent par Mobile Money, et
 * un propriétaire ne publie qu'une fois son identité vérifiée.
 */
const CHATS = [
  {
    good: false,
    name: 'Un « propriétaire » inconnu',
    messages: [
      { me: true, text: 'Et ma caution, je la récupère comment ?' },
      { me: false, text: 'Envoie d’abord en espèces, on verra après.' },
      { me: true, text: 'Il y aura un état des lieux ?' },
      { me: false, text: 'Pas besoin, on se fait confiance.' },
      { me: true, text: 'Un reçu pour le loyer, au moins ?' },
      { me: false, text: 'Entre nous, pas la peine.' },
      { me: true, text: 'Allô ? …' }
    ]
  },
  {
    good: true,
    name: 'Avec Ekaaro',
    messages: [
      { me: true, text: 'Et ma caution, je la récupère comment ?' },
      { me: false, text: 'Elle est gardée par Ekaaro pendant le bail, pas par le propriétaire.' },
      { me: true, text: 'Il y aura un état des lieux ?' },
      { me: false, text: 'Oui, signé des deux côtés, photos à l’appui.' },
      { me: true, text: 'Et mes loyers ?' },
      { me: false, text: 'Par Mobile Money, avec une trace à chaque paiement.' },
      { me: true, text: 'Et qui me loue ?' },
      { me: false, text: 'Un propriétaire dont l’identité a été vérifiée.' }
    ]
  }
]

/** Messages affichés par discussion : tous par défaut (rendu serveur, animations réduites). */
const chatShown = ref(CHATS.map(c => c.messages.length))
const chatEls = ref<HTMLElement[]>([])
const chatTimers: ReturnType<typeof setInterval>[] = []
let chatObserver: IntersectionObserver | undefined

/** Chaque discussion se déroule quand elle arrive à l'écran (sur mobile, l'une après l'autre). */
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  chatShown.value = CHATS.map(() => 0)
  chatObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      chatObserver?.unobserve(entry.target)
      const i = chatEls.value.indexOf(entry.target as HTMLElement)
      const timer = setInterval(() => {
        chatShown.value[i]! += 1
        if (chatShown.value[i]! >= CHATS[i]!.messages.length) clearInterval(timer)
      }, 650)
      chatTimers.push(timer)
    }
  }, { threshold: 0.35 })
  chatEls.value.forEach(el => chatObserver!.observe(el))
})
onBeforeUnmount(() => {
  chatObserver?.disconnect()
  chatTimers.forEach(clearInterval)
})

/* Trois étapes, de la recherche aux clés (pendant du « Trois minutes, de l'envie au billet » de Veep). */
const STEPS = [
  { tone: 'bg-tile-clay text-tile-clay-ink', title: 'Cherchez', text: 'Par ville, quartier et budget, à la nuit ou au mois. Les propriétaires sont vérifiés avant de publier.' },
  { tone: 'bg-tile-green text-tile-green-ink', title: 'Réservez ou candidatez', text: 'Un séjour se réserve et se paie en ligne. Pour une location, demandez une visite ou envoyez votre candidature.' },
  { tone: 'bg-tile-sky text-tile-sky-ink', title: 'Emménagez serein', text: 'Bail signé dans l’application, caution gardée par Ekaaro, état des lieux signé par vous et le propriétaire.' }
]

const LANDLORD_POINTS = ['Publiez votre bien', 'Loyers encaissés par Mobile Money', 'Caution gardée par Ekaaro pendant le bail']
/* ---- Héros : trois écrans qui défilent dans la carte (glissé, points, avance automatique) ---- */
const HERO_SLIDES = [
  { title: 'Le bon logement,', accent: 'en toute confiance.', text: 'Des propriétaires vérifiés, une caution gardée par Ekaaro et un état des lieux signé des deux côtés.', landlord: false },
  { title: 'Une nuit ou un bail,', accent: 'à vous de choisir.', text: 'Studios, chambres-salon et maisons. Réservez un séjour en ligne, ou déposez votre candidature pour une location.', landlord: false },
  { title: 'Propriétaire ?', accent: 'Louez sereinement.', text: 'Publiez votre bien, encaissez vos loyers par Mobile Money, la caution est gardée par Ekaaro pendant le bail.', landlord: true }
]
const heroTrack = ref<HTMLElement | null>(null)
const heroIndex = ref(0)
/** Survol, toucher ou focus : l'avance automatique attend. */
const heroPaused = ref(false)

function showHeroSlide(i: number) {
  const el = heroTrack.value
  el?.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
}
function onHeroScroll() {
  const el = heroTrack.value
  if (el) heroIndex.value = Math.round(el.scrollLeft / el.clientWidth)
}

let heroTimer: ReturnType<typeof setInterval> | undefined
watch([heroIndex, heroPaused], () => {
  clearInterval(heroTimer)
  if (heroPaused.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  heroTimer = setInterval(() => showHeroSlide((heroIndex.value + 1) % HERO_SLIDES.length), 7000)
})
onMounted(() => {
  // Relance le minuteur une fois la piste montée.
  heroPaused.value = true
  nextTick(() => { heroPaused.value = false })
})
onBeforeUnmount(() => clearInterval(heroTimer))
</script>

<template>
  <!--
    Accueil sur le modèle de Veep : héros en carte, tuiles pastel par type
    de logement, annonces avec puces nuit / mois, section « Pourquoi Ekaaro » en discussions, trois étapes, bloc
    propriétaires. Colonne flexible : sur mobile (< md), les annonces passent juste sous le héros
    (`max-md:order-*` sur les catégories et la fin de page), pour qu'elles se voient dès le premier
    écran. Sur ordinateur, l'ordre du document est l'ordre affiché.
  -->
  <div class="flex animate-[im-fade_.35s_ease_backwards] flex-col">
    <div>
      <!-- Héros en grande carte blanche posée sur une seconde carte sable, photos rondes et formes aux angles -->
      <section class="mx-auto max-w-[1240px] px-3 pb-2 pt-3 md:px-[26px] md:pt-6">
        <div class="relative">
          <div class="absolute -inset-x-2 bottom-1.5 top-8 rounded-[40px] bg-sand-300 md:-inset-x-3 md:rounded-[56px]" aria-hidden="true" />

          <div class="relative overflow-hidden rounded-[34px] border border-sand-300 bg-white px-5 pb-5 pt-10 md:rounded-[48px] md:px-10 md:pb-10 md:pt-20 lg:min-h-[500px]">
            <!-- Formes décoratives : terracotta à gauche, vert en haut à droite -->
            <svg class="pointer-events-none absolute left-0 top-[88px] hidden h-[340px] w-[140px] md:block" viewBox="0 0 140 340" fill="none" aria-hidden="true">
              <path d="M0 0C74 4 112 52 96 104C150 132 150 214 96 262C68 288 34 316 0 340Z" class="fill-clay-100" />
              <path d="M0 26C52 30 82 68 68 112C114 140 112 204 68 242C48 260 24 278 0 294Z" class="fill-clay-200" />
              <path d="M0 60C28 66 42 92 30 126M14 156C66 164 72 204 0 256" class="stroke-white" stroke-width="3" stroke-linecap="round" />
            </svg>
            <svg class="pointer-events-none absolute right-0 top-0 h-[90px] w-[130px] md:h-[190px] md:w-[280px]" viewBox="0 0 280 190" fill="none" aria-hidden="true">
              <path d="M22 0H280V190L96 118C52 100 28 62 22 0Z" class="fill-green-100" />
              <path d="M52 0H280V142L128 86C86 70 62 42 52 0Z" class="fill-green-700" />
              <path d="M84 10L280 86M104 40L280 108" class="stroke-white" stroke-width="3" stroke-linecap="round" />
            </svg>

            <!-- Petits motifs (à partir de 1024 px : en dessous, ils toucheraient le titre) -->
            <div class="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
              <svg class="absolute right-[6%] top-[54%] h-12 w-12 rotate-[10deg] text-clay-500" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                <path d="M24 5V17M24 31V43M5 24H17M31 24H43" />
              </svg>
            </div>

            <div
              class="relative mx-auto max-w-[620px]"
              role="region"
              aria-roledescription="carrousel"
              aria-label="Présentation d’Ekaaro"
              @mouseenter="heroPaused = true"
              @mouseleave="heroPaused = false"
              @focusin="heroPaused = true"
              @focusout="heroPaused = false"
              @touchstart.passive="heroPaused = true"
              @touchend.passive="heroPaused = false"
            >
              <div ref="heroTrack" class="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" @scroll.passive="onHeroScroll">
                <div
                  v-for="(slide, i) in HERO_SLIDES"
                  :key="slide.title"
                  class="w-full flex-none snap-center px-1 pb-10 text-center"
                  :inert="i !== heroIndex"
                >
                  <component :is="i ? 'h2' : 'h1'" class="m-0 text-balance font-display text-[34px] font-extrabold leading-[1.04] tracking-[-.04em] text-[var(--text-primary)] md:text-[58px]">
                    {{ slide.title }} <span class="block text-clay-500">{{ slide.accent }}</span>
                  </component>
                  <p class="mx-auto mb-0 mt-4 max-w-[500px] text-pretty text-[16px] leading-[1.6] text-[var(--text-secondary)] md:mt-6 md:text-[18px]">{{ slide.text }}</p>
                  <div class="mt-6 flex flex-wrap items-center justify-center gap-3 md:mt-9">
                    <NuxtLink
                      :to="slide.landlord ? '/louer' : searchLink"
                      class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]"
                    >{{ slide.landlord ? 'Publier mon bien' : 'Trouver mon logement' }}<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" /></NuxtLink>
                    <NuxtLink
                      :to="slide.landlord ? searchLink : '/louer'"
                      class="hidden items-center rounded-pill border sm:inline-flex border-[var(--border-default)] bg-white px-7 py-3.5 text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:border-green-600 hover:text-green-700"
                    >{{ slide.landlord ? 'Trouver un logement' : 'Publier mon bien' }}</NuxtLink>
                  </div>
                </div>
              </div>

              <div class="flex justify-center gap-1">
                <button
                  v-for="(slide, i) in HERO_SLIDES"
                  :key="slide.title"
                  type="button"
                  class="grid h-6 place-items-center px-1"
                  :aria-label="`Écran ${i + 1} sur ${HERO_SLIDES.length}`"
                  :aria-current="i === heroIndex"
                  @click="showHeroSlide(i)"
                >
                  <span class="block h-2.5 rounded-pill transition-all duration-[var(--duration-base)]" :class="i === heroIndex ? 'w-9 bg-green-700' : 'w-2.5 bg-sand-400'" />
                </button>
              </div>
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

    <!-- Annonces du mode choisi, par ville — le seul sélecteur nuit / mois de la page est ici, en deux cartes qui disent ce que chaque offre implique -->
    <div>
      <section class="mx-auto max-w-[1240px] px-[26px] pt-10 md:pt-16">
        <!-- Les deux offres, chacune avec ce qu'elle implique : le choix vaut pour toute la page -->
        <div class="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 md:mb-10" role="radiogroup" aria-label="Combien de temps restez-vous ?">
          <button
            v-for="key in RENTAL_KEYS"
            :key="key"
            type="button"
            role="radio"
            :aria-checked="activeRental === key"
            class="flex items-start gap-3.5 rounded-card border-2 p-4 text-left transition-colors duration-[var(--duration-base)] md:p-5"
            :class="activeRental === key ? 'border-green-900 bg-green-900 text-white' : 'border-[var(--border-default)] bg-white text-[var(--text-primary)] hover:border-green-600'"
            @click="chooseRental(key)"
          >
            <span class="mt-1 grid h-5 w-5 flex-none place-items-center rounded-full border-2" :class="activeRental === key ? 'border-white' : 'border-sand-500'" aria-hidden="true">
              <span v-if="activeRental === key" class="h-2.5 w-2.5 rounded-full bg-white" />
            </span>
            <span class="min-w-0">
              <span class="block font-display text-[19px] font-extrabold tracking-[-.02em] md:text-[22px]">{{ RENTAL_META[key].choice }}</span>
              <span class="mt-1 block text-[14px] leading-[1.45]" :class="activeRental === key ? 'text-white/80' : 'text-[var(--text-muted)]'">
                <!-- Le compte n'est affiché que s'il est sûr (catalogue complet) -->
                {{ RENTAL_META[key].hint }}<template v-if="!rentalLoading && statsReliable"> · <b class="whitespace-nowrap">{{ plural(rentalUnits[key].length, 'logement') }}</b></template>
              </span>
            </span>
          </button>
        </div>

        <h2 class="mb-6 mt-0 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[34px]">
          Logements <span class="text-green-600">{{ RENTAL_META[activeRental].unit }}</span>
        </h2>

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
            <NuxtLink :to="groupLink(group)" class="group flex min-w-0 items-center gap-2.5" :aria-label="`Toutes les annonces de ${modeNoun} ${group.rest ? 'au Bénin' : `à ${displayName(group.name)}`}`">
              <h3 class="m-0 truncate font-display text-[21px] font-bold tracking-[-.025em]">{{ group.rest ? group.name : displayName(group.name) }}</h3>
              <span class="grid h-7 w-7 flex-none place-items-center rounded-pill bg-white text-sand-900 shadow-soft transition-colors group-hover:bg-green-700 group-hover:text-white"><ArrowRight class="h-3.5 w-3.5" :stroke-width="2.2" /></span>
            </NuxtLink>
            <div v-if="group.units.length > 3" class="hidden gap-2 sm:flex">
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
              @click="navigateTo(groupLink(group))"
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
            Selon votre choix : {{ RENTAL_META[activeRental].choice.toLowerCase() }}, {{ RENTAL_META[activeRental].unit }}.
          </p>
        </div>
        <div v-if="rentalLoading" class="grid h-[340px] grid-cols-2 gap-3.5" aria-hidden="true">
          <div v-for="i in 2" :key="i" class="animate-[im-pulse_1.6s_ease-in-out_infinite] rounded-card bg-sand-100" />
        </div>
        <template v-else>
          <!-- Mosaïque : seules les villes qui ont des logements, en photo -->
          <div v-if="mosaicCities.length" class="grid auto-rows-[150px] grid-cols-2 gap-3.5 lg:auto-rows-[180px] lg:grid-cols-4">
            <NuxtLink
              v-for="(c, i) in mosaicCities"
              :key="`${activeRental}-${c.id}`"
              :to="cityLink(c.name)"
              :class="mosaicSpan(i, mosaicCities.length)"
              class="group relative flex flex-col justify-end overflow-hidden rounded-card bg-green-800 p-4 text-white shadow-soft transition-shadow duration-[var(--duration-base)] hover:shadow-lift md:p-5"
            >
              <img v-if="c.photo" :src="c.photo" alt="" loading="lazy" class="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none">
              <span class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" aria-hidden="true" />
              <span class="relative block font-display font-extrabold leading-[1.1] tracking-[-.025em]" :class="i ? 'text-[20px]' : 'text-[26px] md:text-[34px]'">{{ displayName(c.name) }}</span>
              <span class="relative mt-1 block text-[14px] leading-[1.4] text-white/90">
                <!-- Catalogue incomplet : ni compte ni « dès », qui seraient peut-être faux -->
                <template v-if="statsReliable">{{ plural(c.count, 'logement') }}<template v-if="c.from"> · dès <b class="whitespace-nowrap">{{ formatFcfaShort(c.from) }}</b> {{ RENTAL_META[activeRental].suffix }}</template></template>
                <template v-else>Voir les logements</template>
              </span>
              <span class="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white text-[var(--text-primary)] transition-transform group-hover:translate-x-0.5" aria-hidden="true"><ArrowRight class="h-4 w-4" :stroke-width="2.2" /></span>
            </NuxtLink>
          </div>

          <!-- Les autres villes, sur une ligne. « Bientôt » seulement si l'absence d'annonce est sûre. -->
          <div v-if="otherCities.length" class="mt-4 flex flex-wrap items-center gap-2 text-[14px] text-[var(--text-muted)]">
            <span class="mr-1 font-bold">{{ statsReliable ? 'Bientôt :' : 'Aussi :' }}</span>
            <template v-for="c in otherCities" :key="c.id">
              <span v-if="statsReliable" class="rounded-pill border border-dashed border-[var(--border-default)] px-3.5 py-1.5 font-semibold">{{ displayName(c.name) }}</span>
              <NuxtLink v-else :to="cityLink(c.name)" class="rounded-pill border border-[var(--border-default)] bg-white px-3.5 py-1.5 font-semibold hover:border-green-600">{{ displayName(c.name) }}</NuxtLink>
            </template>
            <NuxtLink v-if="statsReliable" to="/louer" class="ml-1 font-bold text-green-700 hover:underline">Vous y louez ? Publiez ici</NuxtLink>
          </div>
        </template>
        <button
          v-if="cities.length > mosaicCities.length + otherCities.length"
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

      <!-- Pourquoi Ekaaro : la même question posée à un inconnu, puis avec Ekaaro (données `CHATS`). -->
      <section class="mx-auto mt-16 max-w-[1040px] px-[26px] md:mt-24">
        <div v-reveal class="text-center">
          <p class="m-0 text-[13px] font-extrabold uppercase tracking-[.08em] text-clay-500">Pourquoi Ekaaro</p>
          <h2 class="mb-0 mt-3 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-.035em] md:text-[42px]">La même question, <span class="block text-clay-500">deux réponses.</span></h2>
        </div>

        <div class="mt-9 grid grid-cols-1 gap-5 md:mt-12 md:grid-cols-2">
          <div
            v-for="(chat, c) in CHATS"
            :key="chat.name"
            ref="chatEls"
            class="flex flex-col rounded-[30px] p-4 md:p-5"
            :class="chat.good ? 'bg-green-100' : 'bg-sand-300'"
          >
            <h3 class="m-0 border-b border-black/10 pb-3 text-center text-[14px] font-extrabold" :class="chat.good ? 'text-green-800' : 'text-sand-800'">{{ chat.name }}</h3>
            <ul class="m-0 flex list-none flex-col gap-2.5 p-0 pt-4">
              <li
                v-for="(m, i) in chat.messages"
                :key="m.text"
                class="max-w-[84%] rounded-[20px] px-4 py-2.5 text-[15px] leading-[1.45] transition-[opacity,transform] duration-[var(--duration-slow)]"
                :class="[
                  m.me ? 'self-end rounded-br-[6px] text-white' : 'self-start rounded-bl-[6px] bg-white text-[var(--text-primary)]',
                  m.me ? (chat.good ? 'bg-green-700' : 'bg-sand-700') : '',
                  i < chatShown[c]! ? 'opacity-100' : 'translate-y-2 opacity-0'
                ]"
              ><span class="sr-only">{{ m.me ? 'Vous : ' : 'Réponse : ' }}</span>{{ m.text }}</li>
            </ul>
            <p v-if="!chat.good" class="mb-0 mt-3 text-[12.5px] text-sand-800 transition-opacity" :class="chatShown[c]! >= chat.messages.length ? 'opacity-100' : 'opacity-0'">Vu. Pas de réponse.</p>
          </div>
        </div>

        <p class="mb-0 mt-3 text-center text-[12.5px] text-[var(--text-muted)]">Échanges imaginés, pour illustrer.</p>
        <div class="mt-7 flex justify-center">
          <NuxtLink
            :to="searchLink"
            class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]"
          >Trouver un logement<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" /></NuxtLink>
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
