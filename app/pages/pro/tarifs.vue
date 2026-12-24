<script setup lang="ts">
import { CalendarOff, ChevronLeft, ChevronRight, CirclePause, CirclePlay, DoorOpen, MessageSquare, Plus, Trash2, TriangleAlert, UserMinus } from '@lucide/vue'
import type { AvailabilityBlock, LandlordWaitlistEntry, PropertySearchResult, UnitPricing } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { FREQ_ORDER, addDays, freqLabel, isDayBlocked, quoteStay, stayLimitsLabel, syncedBasePrice, tierMinimum, unusedTiers, type UnusedTier } from '~/utils/stayPricing'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

/**
 * Tarifs et disponibilité d'un logement : les prix en lignes à gauche, le calendrier à droite. Tout
 * ce qui se modifie ou se confirme s'ouvre dans une fenêtre. Logement choisi dans l'URL (`?unit=`).
 */

const route = useRoute()
const landlordPropertiesApi = useLandlordPropertiesApi()
const pricingApi = useUnitPricingApi()
const waitlistApi = useWaitlistApi()
const messagingApi = useMessagingApi()

function formatError(e: unknown, fallback: string) {
  return e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
}
function fmtF(v: number | string) {
  return `${Math.round(Number(v)).toLocaleString('fr-FR').replace(/ /g, ' ')} F`
}
function localIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function fmtDay(iso: string) {
  return frDate(`${iso.slice(0, 10)}T12:00:00`, { day: 'numeric', month: 'short', year: 'numeric' })
}
const todayIso = localIso(new Date())

/* ---- Sélection du logement (préselection via ?unit= depuis la fiche d'un bien) ---- */
type MyUnit = PropertySearchResult['units'][number] & { propertyId: string; label: string }
const myProperties = ref<PropertySearchResult[]>([])
const myUnitsState = ref<'loading' | 'error' | 'empty' | 'success'>('loading')
const selectedUnitId = ref('')
const myUnits = computed<MyUnit[]>(() => myProperties.value.flatMap(p => p.units.map(u => ({ ...u, propertyId: p.id, label: `${u.name} — ${p.name}` }))))
const selectedUnit = computed(() => myUnits.value.find(u => u.id === selectedUnitId.value) ?? null)

async function loadUnits() {
  const page = await landlordPropertiesApi.fetchMine({ limit: 100 })
  myProperties.value = page.data as PropertySearchResult[]
}
function pickUnit(wanted: string) {
  selectedUnitId.value = myUnits.value.some(u => u.id === wanted) ? wanted : (selectedUnitId.value || myUnits.value[0]?.id || '')
}
async function loadAll() {
  myUnitsState.value = 'loading'
  try {
    await loadUnits()
    myUnitsState.value = myUnits.value.length ? 'success' : 'empty'
    pickUnit(String(route.query.unit ?? ''))
  } catch {
    myUnitsState.value = 'error'
  }
}
onMounted(loadAll)
/* Lien profond (?unit=) suivi même si l'on est déjà sur la page ; le logement choisi est reporté dans l'URL. */
const router = useRouter()
watch(() => route.query.unit, v => { if (typeof v === 'string' && v && v !== selectedUnitId.value && myUnitsState.value === 'success') pickUnit(v) })
watch(selectedUnitId, id => { if (id && route.query.unit !== id) router.replace({ query: { ...route.query, unit: id } }) })
const unitOptions = computed(() => myUnits.value.map(u => ({ value: u.id, label: u.label })))
onMounted(() => useLandlordTarifsBadge().markAllSeen())
watch(selectedUnitId, id => {
  if (!id) return
  flash.value = ''
  pricingNote.value = ''
  loadPricing()
  loadWaitlist()
  loadAvailability()
})

/** Résultat de la dernière action réussie, en haut de la page. */
const flash = ref('')
const { request, busy, error: confirmError, ask, close: closeAsk, confirm } = useConfirmAction()

/* ---- Grille tarifaire ---- */
const pricing = ref<UnitPricing[]>([])
const pricingState = ref<'idle' | 'loading' | 'error' | 'success'>('idle')
async function loadPricing() {
  pricingState.value = 'loading'
  try {
    pricing.value = await pricingApi.fetchPricing(selectedUnitId.value)
    pricingState.value = 'success'
  } catch {
    pricingState.value = 'error'
  }
}

const sortedPricing = computed(() => [...pricing.value].sort((a, b) => (FREQ_ORDER as string[]).indexOf(a.billing_frequency) - (FREQ_ORDER as string[]).indexOf(b.billing_frequency)))
const missingFreqs = computed(() => FREQ_ORDER.filter(f => !pricing.value.some(p => p.billing_frequency === f)))
const hasDaily = computed(() => pricing.value.some(p => p.billing_frequency === 'daily' && p.is_available))
/** Tarifs qu'aucun séjour n'utilisera (l'API prend toujours le moins cher) : signalés sur leur ligne. */
const unusedByFreq = computed<Record<string, string>>(() => {
  if (pricingState.value !== 'success') return {}
  const maxStay = Number(selectedUnit.value?.max_duration_days) || null
  return Object.fromEntries(unusedTiers(pricing.value, maxStay).map(u => [u.frequency, unusedText(u)]))
})
function unusedText(u: UnusedTier) {
  const why = u.reason === 'pricier_than_nights'
    ? `${u.nights} nuits au prix de la nuit font déjà ${fmtF(u.nightsCost)}.`
    : u.reason === 'beyond_max_stay'
      ? `il demande au moins ${u.minNights} nuits, et le séjour maximum est de ${u.maxStay} nuits.`
      : `le tarif ${freqLabel(u.beatenBy).toLowerCase()} revient toujours moins cher.`
  return `Aucun séjour ne profitera de ce tarif : ${why}${u.frequency === 'monthly' ? " Il reste le loyer d'une location avec bail." : ''}`
}
/** Un tarif à la nuit, même suspendu : sans lui, le logement ne se réserve pas et la durée de séjour n'a pas de sens. */
const hasAnyDaily = computed(() => pricingState.value === 'success' && pricing.value.some(p => p.billing_frequency === 'daily'))

/** Exemple chiffré avec la vraie règle de l'API (combinaison la moins chère). */
const example = computed(() => {
  if (!hasDaily.value) return null
  for (const n of [10, 35]) {
    const q = quoteStay(n, pricing.value)
    if (q && q.saving > 0) return { nights: n, q }
  }
  return null
})

const pricingNote = ref('')
/** Écart déjà présent à l'ouverture (tarif modifié ailleurs, ou avant ce lot) : signalé, alignement en un clic. */
const baseMismatch = computed(() => (selectedUnit.value && pricingState.value === 'success') ? syncedBasePrice(pricing.value, Number(selectedUnit.value.price)) : null)
/** Le prix de base de l'unité sert à la recherche (filtre budget), aux fiches et au bail : on le réaligne sur la grille. */
async function syncBase() {
  const u = selectedUnit.value
  if (!u) return
  const target = syncedBasePrice(pricing.value, Number(u.price))
  if (target === null) return
  try {
    await landlordPropertiesApi.updateUnit(u.propertyId, u.id, { price: target })
    await loadUnits()
    pricingNote.value = `Prix affiché sur l'annonce mis à jour : ${fmtF(target)}.`
  } catch {
    pricingNote.value = `Le prix affiché sur l'annonce (${fmtF(u.price)}) n'a pas pu être aligné sur ce tarif : modifiez-le depuis la fiche du bien.`
  }
}

/** Fenêtre d'un tarif : `tier` à modifier, ou `null` pour en ajouter un. */
const priceForm = ref<{ tier: UnitPricing | null } | null>(null)
function openPrice(tier: UnitPricing | null) {
  flash.value = ''
  pricingNote.value = ''
  priceForm.value = { tier }
}
async function afterPricing(message: string) {
  priceForm.value = null
  pricingNote.value = ''
  flash.value = message
  await loadPricing()
  await syncBase()
}
/** Un tarif « à la nuit » suspendu ou retiré ferme la réservation en ligne : on le dit avant. Réactiver ne se confirme pas. */
function onPriceMenu(p: UnitPricing, key: string) {
  const name = freqLabel(p.billing_frequency).toLowerCase()
  const daily = p.billing_frequency === 'daily'
  flash.value = ''
  if (key === 'resume') return resume(p)
  if (key === 'suspend') {
    return ask({
      title: `Suspendre le tarif ${name} ?`,
      text: daily ? "Ce logement ne pourra plus être réservé en séjour, jusqu'à ce que vous le réactiviez." : "Il ne s'appliquera plus aux séjours, jusqu'à ce que vous le réactiviez.",
      confirm: 'Suspendre',
      fallback: 'La modification a échoué.',
      run: async () => {
        await pricingApi.updatePricing(selectedUnitId.value, p.id, { is_available: false })
        await afterPricing(`Tarif «\u00a0${name}\u00a0» suspendu.`)
      }
    })
  }
  ask({
    title: `Retirer le tarif ${name} ?`,
    text: daily ? 'Il sera supprimé, et ce logement ne pourra plus être réservé en séjour.' : 'Il sera supprimé de votre grille.',
    confirm: 'Retirer',
    fallback: 'Le retrait a échoué.',
    run: async () => {
      await pricingApi.removePricing(selectedUnitId.value, p.id)
      await afterPricing(`Tarif «\u00a0${name}\u00a0» retiré.`)
    }
  })
}
const pricingError = ref('')
async function resume(p: UnitPricing) {
  pricingError.value = ''
  try {
    await pricingApi.updatePricing(selectedUnitId.value, p.id, { is_available: true })
    await afterPricing(`Tarif «\u00a0${freqLabel(p.billing_frequency).toLowerCase()}\u00a0» réactivé.`)
  } catch (e) {
    pricingError.value = formatError(e, 'La modification a échoué.')
  }
}
function priceMenu(p: UnitPricing) {
  return [
    p.is_available ? { key: 'suspend', label: 'Suspendre', icon: CirclePause } : { key: 'resume', label: 'Réactiver', icon: CirclePlay },
    { key: 'remove', label: 'Retirer', icon: Trash2, danger: true }
  ]
}

/* ---- Durée de séjour ---- */
const limitsOpen = ref(false)
async function onLimitsSaved() {
  limitsOpen.value = false
  flash.value = "Durée de séjour enregistrée : elle s'applique aux prochaines réservations."
  await loadUnits().catch(() => {})
}

/* ---- Liste d'attente ---- */
const waitlist = ref<LandlordWaitlistEntry[]>([])
const waitlistState = ref<'idle' | 'loading' | 'error' | 'success'>('idle')
const waitlistError = ref('')
async function loadWaitlist() {
  waitlistState.value = 'loading'
  waitlistError.value = ''
  try {
    waitlist.value = await waitlistApi.fetchForUnit(selectedUnitId.value)
    waitlistState.value = 'success'
  } catch {
    waitlistState.value = 'error'
  }
}
function waitlistName(w: LandlordWaitlistEntry) {
  return `${w.tenant.first_name ?? ''} ${w.tenant.last_name ?? ''}`.trim() || 'Locataire'
}
/** L'API ne prévient jamais automatiquement (constaté en live) : écrire au locataire est le seul moyen réel. */
async function contactWaitlistTenant(w: LandlordWaitlistEntry) {
  waitlistError.value = ''
  try {
    const conv = await messagingApi.openConversation(selectedUnitId.value, w.tenant.id)
    await navigateTo({ path: '/pro/messages', query: { conversation: conv.id } })
  } catch (e) {
    waitlistError.value = formatError(e, "Impossible d'ouvrir la conversation.")
  }
}
function askRemoveWaiting(w: LandlordWaitlistEntry) {
  flash.value = ''
  ask({
    title: `Retirer ${waitlistName(w)} ?`,
    text: "Cette personne quitte votre liste d'attente. Rien ne lui est envoyé.",
    confirm: 'Retirer',
    fallback: 'Le retrait a échoué.',
    run: async () => {
      await waitlistApi.removeEntry(selectedUnitId.value, w.tenant.id)
      waitlist.value = waitlist.value.filter(x => x.id !== w.id)
    }
  })
}

/* ---- Calendrier ---- */
const availability = ref<AvailabilityBlock[]>([])
const availabilityState = ref<'idle' | 'loading' | 'error' | 'success'>('idle')
const unitPartsFailed = computed(() => [pricingState.value, waitlistState.value, availabilityState.value].includes('error'))
function retryUnitParts() {
  if (pricingState.value === 'error') loadPricing()
  if (waitlistState.value === 'error') loadWaitlist()
  if (availabilityState.value === 'error') loadAvailability()
}
async function loadAvailability() {
  availabilityState.value = 'loading'
  try {
    availability.value = await pricingApi.fetchAvailability(selectedUnitId.value)
    availabilityState.value = 'success'
  } catch {
    availabilityState.value = 'error'
  }
}

/**
 * `GET /units/:id/availability` ne renvoie ni l'id ni le motif d'un blocage
 * (constaté en live) : seul `POST` renvoie l'id nécessaire au `DELETE`. On le
 * mémorise donc sur cet appareil pour permettre le retrait — un blocage créé
 * ailleurs ne peut pas être retiré tant que l'API ne l'expose pas.
 */
interface KnownBlock { id: string; start_date: string; end_date: string; note: string | null }
function knownKey(unitId: string) {
  return `immo:manual-blocks:${unitId}`
}
function readKnown(unitId: string): KnownBlock[] {
  try {
    return JSON.parse(localStorage.getItem(knownKey(unitId)) ?? '[]') as KnownBlock[]
  } catch {
    return []
  }
}
function writeKnown(unitId: string, list: KnownBlock[]) {
  try {
    localStorage.setItem(knownKey(unitId), JSON.stringify(list))
  } catch {
    // stockage indisponible (navigation privée…) : le retrait ne sera simplement pas proposé
  }
}
const knownBlocks = ref<KnownBlock[]>([])
watch(selectedUnitId, id => { knownBlocks.value = id ? readKnown(id) : [] })
function knownFor(b: AvailabilityBlock) {
  return knownBlocks.value.find(k => k.start_date === b.start_date.slice(0, 10) && k.end_date === b.end_date?.slice(0, 10))
}

const BLOCK_LABEL: Record<string, string> = { lease: 'Bail', short_stay_booking: 'Séjour', manual: 'Blocage manuel' }
/* Séjour et blocage manuel étaient presque blancs (#e9f1f4, #ece5da) : on ne les distinguait pas d'un jour libre. */
const BLOCK_COLOR: Record<string, string> = { lease: 'bg-green-300 text-green-900', short_stay_booking: 'bg-info-fg/30 text-info-fg-deep', manual: 'bg-sand-400 text-sand-900' }

const monthOffset = ref(0)
const shownMonth = computed(() => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + monthOffset.value, 1)
})
const monthLabel = computed(() => frDate(shownMonth.value, { month: 'long', year: 'numeric' }))
const calendarCells = computed(() => {
  const m = shownMonth.value
  const firstWeekday = (m.getDay() + 6) % 7
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const out: { d: number | null; iso: string; block: AvailabilityBlock | undefined; past: boolean }[] = Array.from({ length: firstWeekday }, () => ({ d: null, iso: '', block: undefined, past: false }))
  for (let d = 1; d <= days; d++) {
    const iso = localIso(new Date(m.getFullYear(), m.getMonth(), d))
    out.push({ d, iso, block: availability.value.find(b => isDayBlocked(iso, [b])), past: iso < todayIso })
  }
  return out
})
/** Blocages en cours ou à venir, du plus proche au plus lointain — visibles même hors du mois affiché. */
const upcomingBlocks = computed(() => availability.value
  .filter(b => !b.end_date || b.end_date.slice(0, 10) > todayIso)
  .sort((a, b) => a.start_date.localeCompare(b.start_date)))
function blockRange(b: AvailabilityBlock) {
  if (!b.end_date) return `depuis le ${fmtDay(b.start_date)} (sans date de fin)`
  const last = addDays(b.end_date.slice(0, 10), -1)
  return last === b.start_date.slice(0, 10) ? `le ${fmtDay(b.start_date)}` : `du ${fmtDay(b.start_date)} au ${fmtDay(last)} inclus`
}

const blocking = ref(false)
async function onBlocked(block: KnownBlock) {
  blocking.value = false
  knownBlocks.value = [...knownBlocks.value, block]
  writeKnown(selectedUnitId.value, knownBlocks.value)
  flash.value = `Dates bloquées : ${blockRange({ ...block, blocked_by: 'manual' })}.`
  await loadAvailability()
}
/** Débloquer rouvre les dates à la réservation. Un blocage déjà disparu côté API (404) est simplement oublié. */
function askUnblock(b: AvailabilityBlock) {
  const k = knownFor(b)
  if (!k) return
  flash.value = ''
  ask({
    title: 'Débloquer ces dates ?',
    text: `Elles redeviennent réservables en ligne : ${blockRange(b)}.`,
    confirm: 'Débloquer',
    keep: 'Annuler',
    tone: 'primary',
    fallback: 'Le retrait a échoué.',
    run: async () => {
      try {
        await pricingApi.unblockAvailability(selectedUnitId.value, k.id)
      } catch (e) {
        if (!(e instanceof ApiRequestError && e.status === 404)) throw e
      }
      knownBlocks.value = knownBlocks.value.filter(x => x.id !== k.id)
      writeKnown(selectedUnitId.value, knownBlocks.value)
      flash.value = `Dates rouvertes à la réservation : ${blockRange(b)}.`
      await loadAvailability()
    }
  })
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="myUnitsState === 'loading'" class="flex flex-col gap-3.5">
      <DataSkeletonCard :height="42" :lines="0" />
      <DataSkeletonCard :height="180" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="myUnitsState === 'error'" tone="danger">
      Impossible de charger vos logements pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="loadAll">Réessayer</button>
    </FeedbackAlertBanner>
    <ProEmptyPanel v-else-if="myUnitsState === 'empty'" :icon="DoorOpen" title="Aucun logement à tarifer" text="Les tarifs et le calendrier se règlent logement par logement. Ajoutez d'abord un bien avec au moins un logement.">
      <NuxtLink to="/pro/biens" class="inline-flex items-center gap-1.5 rounded-md bg-[image:var(--action-primary)] px-5 py-3 text-[15px] font-bold text-white shadow-action">Mes biens</NuxtLink>
    </ProEmptyPanel>

    <template v-else>
      <!-- Tarifs, liste d'attente et calendrier du logement : un seul bandeau d'erreur pour les trois (audit D7). -->
      <FeedbackPartialError v-if="unitPartsFailed" class="mb-4.5" @retry="retryUnitParts" />
      <div class="mb-4.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <select v-model="selectedUnitId" aria-label="Logement" class="h-[42px] w-full max-w-full sm:w-auto cursor-pointer rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold text-sand-900 outline-none">
          <option v-for="u in unitOptions" :key="u.value" :value="u.value">{{ u.label }}</option>
        </select>
        <span v-if="selectedUnit" class="min-w-0 text-[13px] text-[var(--text-faint)]">Prix affiché sur l'annonce : <strong class="font-mono text-[14px] text-[var(--text-primary)]">{{ fmtF(selectedUnit.price) }}</strong></span>
        <NuxtLink v-if="selectedUnit" :to="`/pro/biens/fiche?id=${selectedUnit.propertyId}`" class="ml-auto text-[14px] font-bold text-green-700">Fiche du bien</NuxtLink>
      </div>

      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}<template v-if="pricingNote"> {{ pricingNote }}</template></p>
      <p v-else-if="pricingNote" class="mb-4.5 mt-0 rounded-md bg-sand-100 px-3.5 py-2.5 text-[14px] text-[var(--text-secondary)]" role="status">{{ pricingNote }}</p>
      <p v-if="pricingError" class="mb-4.5 mt-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ pricingError }}</p>

      <DataColumns>
        <section class="rounded-card bg-white px-4 pb-1 pt-5 shadow-soft sm:px-5.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="m-0 text-[17px] font-bold">Prix</h2>
            <CoreButton v-if="pricingState === 'success' && missingFreqs.length" size="sm" tone="secondary" @click="openPrice(null)"><span class="inline-flex items-center gap-1.5"><Plus class="h-4 w-4" :stroke-width="1.9" />Ajouter un tarif</span></CoreButton>
          </div>
          <p v-if="pricingState === 'success'" class="mb-1 mt-1 text-[15px] leading-[1.55] text-[var(--text-muted)]">
            <template v-if="hasDaily">Ouvert à la réservation en ligne. Le tarif le moins cher s'applique tout seul aux longs séjours<template v-if="example"> : {{ example.nights }} nuits coûtent {{ fmtF(example.q.total) }} au lieu de {{ fmtF(example.q.total + example.q.saving) }}</template>.</template>
            <template v-else>Ce logement se loue avec un bail. Pour l'ouvrir aussi aux séjours, ajoutez un tarif à la nuit.</template>
          </p>
          <div v-if="baseMismatch !== null && selectedUnit" class="mt-3 flex flex-wrap items-center gap-2.5 rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-[14px] text-warn-fg">
            <span class="min-w-0 flex-1 basis-[200px]">L'annonce affiche {{ fmtF(selectedUnit.price) }}, mais votre grille dit {{ fmtF(baseMismatch) }}. La recherche et le bail utilisent le prix de l'annonce.</span>
            <CoreButton size="sm" tone="secondary" @click="syncBase">Aligner</CoreButton>
          </div>

          <div v-if="pricingState === 'loading' || pricingState === 'idle'" class="py-3.5"><DataSkeletonCard :height="44" :lines="0" /></div>
          <p v-else-if="pricingState === 'error'" class="mb-4 mt-2 text-[15px] text-[var(--text-muted)]">Tarifs pas disponibles pour le moment.</p>
          <p v-else-if="!pricing.length" class="mb-4 mt-2 text-[15px] text-[var(--text-muted)]">Aucun tarif : le logement se loue au prix affiché sur l'annonce.</p>
          <ul v-else class="m-0 list-none p-0">
            <DataListRow v-for="p in sortedPricing" :key="p.id" :title="freqLabel(p.billing_frequency)" :subtitle="tierMinimum(p)">
              <template v-if="p.is_available && unusedByFreq[p.billing_frequency]" #note>
                <p class="mb-0 mt-1 flex items-start gap-1.5 text-[14px] leading-[1.45] text-warn-fg-deep"><TriangleAlert class="mt-0.5 h-3.5 w-3.5 flex-none" :stroke-width="2" />{{ unusedByFreq[p.billing_frequency] }}</p>
              </template>
              <p class="m-0 text-[16px] font-bold" :class="p.is_available ? '' : 'text-[var(--text-faint)] line-through'">{{ fmtF(p.price) }}</p>
              <p v-if="!p.is_available" class="mb-0 mt-0.5 text-[14px] font-semibold text-warn-fg">Suspendu</p>
              <template #action><CoreButton size="sm" tone="secondary" @click="openPrice(p)">Modifier</CoreButton></template>
              <template #menu><CoreActionMenu :label="`Actions du tarif ${freqLabel(p.billing_frequency).toLowerCase()}`" :items="priceMenu(p)" @select="k => onPriceMenu(p, k)" /></template>
            </DataListRow>
            <!-- Seulement pour un logement qui se réserve à la nuit. -->
            <DataListRow v-if="hasAnyDaily" title="Durée de séjour" subtitle="À respecter pour réserver">
              <p class="m-0 text-[16px] font-bold">{{ stayLimitsLabel(selectedUnit?.min_duration_days, selectedUnit?.max_duration_days) }}</p>
              <template #action><CoreButton size="sm" tone="secondary" @click="limitsOpen = true; flash = ''">Modifier</CoreButton></template>
              <template #menu><span class="block w-11" aria-hidden="true" /></template>
            </DataListRow>
          </ul>
        </section>

        <section class="rounded-card bg-white px-4 pb-1 pt-5 shadow-soft sm:px-5.5">
          <h2 class="m-0 text-[17px] font-bold">Liste d'attente</h2>
          <div v-if="waitlistState === 'loading' || waitlistState === 'idle'" class="py-3.5"><DataSkeletonCard :height="44" :lines="0" /></div>
          <p v-else-if="waitlistState === 'error'" class="mb-4 mt-1 text-[15px] text-[var(--text-muted)]">Liste d'attente pas disponible pour le moment.</p>
          <p v-else-if="!waitlist.length" class="mb-4 mt-1 text-[15px] text-[var(--text-muted)]">Personne pour l'instant. Les locataires s'inscrivent depuis l'annonce quand le logement est occupé.</p>
          <template v-else>
            <p class="mb-1 mt-1 text-[15px] text-[var(--text-muted)]">Ils sont prévenus automatiquement quand le logement redevient libre.</p>
            <ul class="m-0 list-none p-0">
              <DataListRow v-for="w in waitlist" :key="w.id" :title="waitlistName(w)" :subtitle="w.message ? `« ${w.message} »` : undefined">
                <template #lead><CoreAvatar :name="waitlistName(w)" :size="46" /></template>
                <p class="m-0 text-[14px] text-[var(--text-muted)]">{{ w.notified_at ? `Prévenu le ${fmtDay(w.notified_at)}` : `Inscrit le ${fmtDay(w.created_at)}` }}</p>
                <template #action><CoreButton size="sm" tone="secondary" @click="contactWaitlistTenant(w)"><span class="inline-flex items-center gap-1.5"><MessageSquare class="h-4 w-4" :stroke-width="1.9" />Écrire</span></CoreButton></template>
                <template #menu><CoreActionMenu :label="`Actions pour ${waitlistName(w)}`" :items="[{ key: 'remove', label: 'Retirer de la liste', icon: UserMinus, danger: true }]" @select="askRemoveWaiting(w)" /></template>
              </DataListRow>
            </ul>
          </template>
          <p v-if="waitlistError" class="mb-4 mt-2.5 text-[14px] font-semibold text-danger-fg" role="alert">{{ waitlistError }}</p>
        </section>

        <template #side>
        <!-- Calendrier -->
        <section class="min-w-0 rounded-card bg-white shadow-soft p-4 sm:p-5.5">
          <div class="mb-3.5 flex items-center justify-between gap-2">
            <button type="button" class="grid h-11 w-11 place-items-center rounded-pill border border-[var(--border-default)] bg-white text-sand-900 disabled:opacity-40" aria-label="Mois précédent" :disabled="monthOffset <= 0" @click="monthOffset--"><ChevronLeft class="h-4 w-4" :stroke-width="1.9" /></button>
            <h2 class="m-0 text-[16px] font-bold capitalize">{{ monthLabel }}</h2>
            <button type="button" class="grid h-11 w-11 place-items-center rounded-pill border border-[var(--border-default)] bg-white text-sand-900" aria-label="Mois suivant" @click="monthOffset++"><ChevronRight class="h-4 w-4" :stroke-width="1.9" /></button>
          </div>

          <DataSkeletonCard v-if="availabilityState === 'loading'" :height="220" :lines="0" />
          <p v-else-if="availabilityState === 'error'" class="m-0 text-[15px] text-[var(--text-muted)]">Calendrier pas disponible pour le moment.</p>
          <template v-else>
            <div class="mb-1 grid grid-cols-7 gap-1.5 text-center text-[13px] font-bold text-[var(--text-faint)]">
              <span v-for="(d, i) in ['L', 'M', 'M', 'J', 'V', 'S', 'D']" :key="i">{{ d }}</span>
            </div>
            <div class="grid grid-cols-7 gap-1.5">
              <div v-for="(c, i) in calendarCells" :key="i" class="aspect-square rounded-sm">
                <div
                  v-if="c.d"
                  class="grid h-full w-full place-items-center rounded-sm font-mono text-[13px] font-bold"
                  :class="[c.block ? (BLOCK_COLOR[c.block.blocked_by] ?? 'bg-sand-400') : 'border border-sand-200 bg-white text-[var(--text-secondary)]', c.past ? 'opacity-40' : '']"
                  :title="c.block ? BLOCK_LABEL[c.block.blocked_by] ?? 'Indisponible' : 'Libre'"
                >{{ c.d }}</div>
              </div>
            </div>
            <div class="mt-3.5 flex flex-wrap gap-3.5">
              <span class="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><span class="h-3 w-3 rounded-xs" :class="BLOCK_COLOR.lease" />Bail</span>
              <span class="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><span class="h-3 w-3 rounded-xs" :class="BLOCK_COLOR.short_stay_booking" />Séjour</span>
              <span class="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><span class="h-3 w-3 rounded-xs" :class="BLOCK_COLOR.manual" />Blocage manuel</span>
              <span class="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><span class="h-3 w-3 rounded-xs border border-sand-200 bg-white" />Libre</span>
            </div>

            <div class="mt-4.5 border-t border-sand-200 pt-4">
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p class="m-0 text-[15px] font-bold">Indisponibilités à venir</p>
                <CoreButton size="sm" tone="secondary" @click="blocking = true; flash = ''"><span class="inline-flex items-center gap-1.5"><CalendarOff class="h-4 w-4" :stroke-width="1.9" />Bloquer des dates</span></CoreButton>
              </div>

              <p v-if="!upcomingBlocks.length" class="m-0 text-[15px] text-[var(--text-muted)]">Aucune indisponibilité prévue<template v-if="hasDaily"> : le logement est libre à la réservation</template>.</p>
              <div v-for="(b, i) in upcomingBlocks" :key="i" class="border-b border-sand-200 py-2.5 last:border-b-0">
                <div class="flex items-center gap-2.5">
                  <span class="h-2.5 w-2.5 flex-none rounded-pill" :class="BLOCK_COLOR[b.blocked_by]?.split(' ')[0] ?? 'bg-sand-400'" />
                  <div class="min-w-0 flex-1">
                    <p class="m-0 text-[15px] font-semibold">{{ BLOCK_LABEL[b.blocked_by] ?? 'Indisponible' }}<template v-if="knownFor(b)?.note"> · {{ knownFor(b)?.note }}</template></p>
                    <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ blockRange(b) }}</p>
                  </div>
                  <button v-if="b.blocked_by === 'manual' && knownFor(b)" type="button" class="min-h-11 rounded-pill px-3 text-[14px] font-bold text-green-700 hover:bg-green-50" @click="askUnblock(b)">Débloquer</button>
                </div>
                <p v-if="b.blocked_by === 'manual' && !knownFor(b)" class="mb-0 mt-1 pl-5 text-[13px] text-[var(--text-faint)]">
                  Créé depuis un autre appareil : <NuxtLink :to="{ path: '/contact', query: { sujet: 'Autre' } }" class="font-bold text-green-700">contactez le support</NuxtLink> pour le retirer.
                </p>
              </div>
            </div>
          </template>
        </section>
        </template>
      </DataColumns>

      <ProPriceModal v-if="priceForm" :unit-id="selectedUnitId" :tier="priceForm.tier" :frequencies="missingFreqs" @close="priceForm = null" @saved="afterPricing" />
      <ProStayLimitsModal v-if="limitsOpen && selectedUnit" :property-id="selectedUnit.propertyId" :unit-id="selectedUnit.id" :min="selectedUnit.min_duration_days" :max="selectedUnit.max_duration_days" @close="limitsOpen = false" @saved="onLimitsSaved" />
      <ProBlockDatesModal v-if="blocking" :unit-id="selectedUnitId" :today="todayIso" @close="blocking = false" @saved="onBlocked" />
      <CoreConfirmModal v-if="request" :title="request.title" :text="request.text" :confirm="request.confirm" :keep="request.keep" :tone="request.tone" :busy="busy" :error="confirmError" @close="closeAsk" @confirm="confirm" />
    </template>
  </div>
</template>
