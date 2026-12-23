<script setup lang="ts">
import {
  ArrowLeft, Building, CalendarRange, CircleCheck, DoorOpen, ExternalLink, ImageOff, Lock, MapPin, Pencil, Plus, Trash
} from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import type { LeaseSummary } from '~/types/tenant'
import type { PointOfInterest } from '~/types/landlordProperty'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { preciseLocation, toCoordinate } from '~/utils/geo'
import { leasePhase } from '~/utils/leases'
import { deleteBlocker, poiTypeLabel } from '~/utils/propertyForm'
import {
  LISTING_HINT, LISTING_LABEL, PROPERTY_STATUS_LABEL, UNIT_STATUS_LABEL, listingState, monthlyRevenue, sortMedia, unitPriceLabel, unitsSummary
} from '~/utils/proProperties'

definePageMeta({ layout: 'pro' })

/**
 * Fiche d'un bien, sur une seule page (23/12/2026) : l'essentiel en tête, les logements juste dessous,
 * puis photos et alentours. Une action visible par ligne, les autres dans « … » ; toute modification
 * s'ouvre dans une fenêtre.
 */

type Unit = PropertySearchResult['units'][number]

const route = useRoute()
const router = useRouter()
const propertyId = String(route.query.id ?? '')
const justCreated = route.query.created === '1'
const searchApi = usePropertySearchApi()
const propertiesApi = useLandlordPropertiesApi()
const leasesApi = useLeasesApi()
const reviewsApi = useReviewsApi()
const authUser = useAuthUser()

function formatError(e: unknown, fallback: string) {
  return e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
}

const property = ref<PropertySearchResult | null>(null)
/** `missing` (404 ou lien sans identifiant) et `error` (réseau, serveur) sont deux écrans différents. */
const state = ref<'loading' | 'success' | 'missing' | 'error'>('loading')

async function load() {
  if (!propertyId) { state.value = 'missing'; return }
  if (!property.value) state.value = 'loading'
  try {
    property.value = await searchApi.fetchById(propertyId)
    state.value = 'success'
  } catch (e) {
    if (property.value) return
    state.value = e instanceof ApiRequestError && e.status === 404 ? 'missing' : 'error'
  }
}

const { canAct, requireVerified } = useVerification()

onMounted(async () => {
  await load()
  // Lien « Ajouter un logement » depuis la liste (?ajout=logement) : la fenêtre s'ouvre directement.
  if (state.value === 'success' && route.query.ajout === 'logement') {
    router.replace({ query: { ...route.query, ajout: undefined } })
    openAddUnit()
  }
})

const UNIT_STATUS_TONE: Record<string, 'ok' | 'warn' | 'neutral'> = { available: 'warn', occupied: 'ok', notice_given: 'neutral', maintenance: 'neutral', coming_soon: 'neutral' }
function unitDetails(u: Unit) {
  const parts: string[] = []
  if (u.bedrooms_count) parts.push(`${u.bedrooms_count} chambre${u.bedrooms_count > 1 ? 's' : ''}`)
  if (u.surface_m2) parts.push(`${u.surface_m2} m²`)
  return parts.join(' · ')
}
const listing = computed(() => listingState(property.value?.units ?? []))

/* ---- Baux du bien : « Voir le bail » sur un logement loué, « Créer un bail » sur un logement libre ---- */
const leases = ref<LeaseSummary[]>([])
const leasesState = ref<'loading' | 'ready' | 'error'>('loading')
async function loadLeases() {
  try {
    const all = await leasesApi.fetchMine()
    // Côté pro, seulement les baux où l'on n'est pas le locataire.
    leases.value = all.filter(l => (l.tenant_id ?? l.tenant.id) !== authUser.value?.id)
    leasesState.value = 'ready'
  } catch {
    leasesState.value = 'error'
  }
}
onMounted(loadLeases)
const OPEN_PHASES = ['draft', 'awaiting_tenant', 'awaiting_entry', 'active', 'notice', 'inconsistent']
/** Bail en cours sur ce logement (le plus avancé si plusieurs) — un brouillon compte aussi : il bloque déjà le calendrier. */
function leaseFor(u: Unit): { id: string; draft: boolean } | null {
  const open = leases.value.filter(l => l.unit?.id === u.id && OPEN_PHASES.includes(leasePhase(l)))
  const signed = open.find(l => leasePhase(l) !== 'draft')
  const pick = signed ?? open[0]
  return pick ? { id: pick.id, draft: !signed } : null
}

/* ---- Logements ---- */
const showAddUnit = ref(false)
const editingUnit = ref<Unit | null>(null)
const flash = ref('')
function openAddUnit() {
  if (requireVerified('ajouter un logement')) showAddUnit.value = true
}
function onUnitCreated() {
  showAddUnit.value = false
  flash.value = "Logement ajouté. S'il est libre, il apparaît dans la recherche d'ici une minute."
  load()
}
function onUnitUpdated() {
  editingUnit.value = null
  flash.value = 'Logement mis à jour.'
  load()
}
const confirmUnitId = ref<string | null>(null)
const unitActionError = ref<{ id: string; text: string } | null>(null)
const deletingUnit = ref(false)
function askDeleteUnit(u: Unit) {
  const blocker = deleteBlocker([u])
  unitActionError.value = blocker ? { id: u.id, text: blocker } : null
  confirmUnitId.value = blocker ? null : u.id
}
async function deleteUnit() {
  if (!property.value || !confirmUnitId.value) return
  const id = confirmUnitId.value
  deletingUnit.value = true
  try {
    await propertiesApi.removeUnit(property.value.id, id)
    confirmUnitId.value = null
    flash.value = 'Logement supprimé, avec ses tarifs.'
    await load()
  } catch (e) {
    unitActionError.value = { id, text: formatError(e, 'La suppression a échoué.') }
  } finally {
    deletingUnit.value = false
  }
}

/*
 * Vérification : `PATCH /property/:id` et la création/modification de logements
 * exigent un compte vérifié (403 `KYC_REQUIRED`, `VerifiedUserGuard`). Les
 * boutons concernés portent un cadenas et ouvrent la fenêtre explicative.
 */

/* ---- Modifier le bien ---- */
const editingProperty = ref<false | 'form' | 'map'>(false)
function openEditProperty(target: 'form' | 'map') {
  if (requireVerified('modifier ce bien')) editingProperty.value = target
}
function onPropertySaved() {
  editingProperty.value = false
  flash.value = "Modifications enregistrées. Elles apparaissent sur l'annonce d'ici une minute."
  load()
}
/** `preciseLocation` écarte les points hors du Bénin. */
const savedGps = computed(() => (property.value ? preciseLocation(property.value.gps_latitude, property.value.gps_longitude) : null))
const storedGpsInvalid = computed(() => !savedGps.value && toCoordinate(property.value?.gps_latitude) !== null && toCoordinate(property.value?.gps_longitude) !== null)

/* ---- Suppression du bien — l'API ne vérifie aucun bail actif, le garde-fou est ici ---- */
const confirmDeleteProperty = ref(false)
const deletePropertyError = ref('')
const deletingProperty = ref(false)
function askDeleteProperty() {
  deletePropertyError.value = property.value ? (deleteBlocker(property.value.units) ?? '') : ''
  confirmDeleteProperty.value = !deletePropertyError.value
}
async function deleteProperty() {
  if (!property.value) return
  deletingProperty.value = true
  try {
    await propertiesApi.remove(property.value.id)
    await navigateTo('/pro/biens')
  } catch (e) {
    deletePropertyError.value = formatError(e, 'La suppression a échoué.')
    confirmDeleteProperty.value = false
  } finally {
    deletingProperty.value = false
  }
}

/* ---- Photos ---- */
const showPhotos = ref(false)
const sortedMedia = computed(() => sortMedia(property.value?.media ?? []))
const coverUrl = computed(() => sortedMedia.value[0]?.url)
const PHOTOS_SHOWN = 6

/* ---- Alentours (points d'intérêt) ---- */
const showPois = ref(false)
const pois = ref<PointOfInterest[]>([])
const poiState = ref<'loading' | 'success' | 'error'>('loading')
async function loadPois() {
  if (!propertyId) return
  try {
    pois.value = await propertiesApi.listPois(propertyId)
    poiState.value = 'success'
  } catch {
    // Une relecture ratée garde la liste déjà affichée.
    if (poiState.value !== 'success') poiState.value = 'error'
  }
}
onMounted(loadPois)
function poiText(p: PointOfInterest) {
  return [poiTypeLabel(p.poi_type), p.name].filter(Boolean).join(' ') + (p.distance_meters != null ? `, ${p.distance_meters} m` : '')
}

/* ---- Avis : une note seulement s'il y en a ---- */
const reviewStats = ref<{ average: number; count: number } | null>(null)
watch(() => property.value?.id, async id => {
  if (!id) return
  try {
    reviewStats.value = await reviewsApi.fetchPropertyStats(id)
  } catch {
    reviewStats.value = null
  }
})

/* ---- Menus « … » ---- */
const propertyMenu = computed(() => [
  { key: 'view', label: "Voir l'annonce", icon: ExternalLink, to: `/biens/${propertyId}`, external: true },
  { key: 'pricing', label: 'Tarifs et disponibilité', icon: CalendarRange, to: '/pro/tarifs' },
  { key: 'delete', label: 'Supprimer le bien', icon: Trash, danger: true }
])
function unitMenu(u: Unit) {
  return [
    { key: 'pricing', label: 'Tarifs et disponibilité', icon: CalendarRange, to: { path: '/pro/tarifs', query: { unit: u.id } } },
    { key: 'edit', label: 'Modifier', icon: Pencil, locked: !canAct.value },
    { key: 'delete', label: 'Supprimer', icon: Trash, danger: true }
  ]
}
function onUnitAction(key: string, u: Unit) {
  if (key === 'edit' && requireVerified('modifier ce logement')) editingUnit.value = u
  if (key === 'delete') askDeleteUnit(u)
}
/** L'action visible d'un logement : son bail, ou en créer un. */
function unitAction(u: Unit): { label: string; to: string | { path: string; query: Record<string, string> } } | null {
  if (leasesState.value === 'loading') return null
  if (leasesState.value === 'error') return { label: 'Voir les baux', to: '/pro/baux' }
  const lease = leaseFor(u)
  if (lease) return { label: lease.draft ? 'Finir le bail' : 'Voir le bail', to: `/pro/baux/${lease.id}` }
  return { label: 'Créer un bail', to: { path: '/pro/baux/nouveau', query: { unitId: u.id } } }
}
const revenue = computed(() => monthlyRevenue(property.value?.units ?? []))
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/pro/biens" class="mb-4 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" /> Mes biens
    </NuxtLink>

    <div v-if="state === 'loading'" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="110" :lines="1" />
      <DataSkeletonCard :height="200" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce bien pour le moment : la connexion ou le serveur n'a pas répondu.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="state === 'missing' || !property" :icon="Building" title="Ce bien est introuvable" text="Il a peut-être été supprimé, ou le lien est incomplet.">
      <NuxtLink to="/pro/biens" class="inline-flex items-center rounded-md border border-[var(--border-default)] bg-white px-5 py-3 text-[15px] font-bold text-sand-900">Retour à mes biens</NuxtLink>
    </ProEmptyPanel>

    <template v-else>
      <div v-if="justCreated" class="mb-4.5 rounded-md border border-ok-border bg-ok-bg px-4 py-3.5 text-green-900">
        <p class="m-0 flex items-center gap-2 text-[15px] font-bold"><CircleCheck class="h-4.5 w-4.5 flex-none text-ok-fg" :stroke-width="1.9" /> Annonce en ligne.</p>
        <p class="mb-0 mt-1 text-[14px]">Elle apparaît dans la recherche d'ici une minute. La suite : ajoutez d'autres logements, ajustez les tarifs, ou créez le bail d'un locataire déjà trouvé.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <NuxtLink :to="`/biens/${property.id}`" target="_blank" class="inline-flex items-center gap-1.5 rounded-pill border border-ok-border bg-white px-3.5 py-2 text-[14px] font-bold text-green-900">Voir l'annonce <ExternalLink class="h-3.5 w-3.5" :stroke-width="1.9" /></NuxtLink>
          <NuxtLink to="/pro/tarifs" class="inline-flex items-center rounded-pill border border-ok-border bg-white px-3.5 py-2 text-[14px] font-bold text-green-900">Tarifs et disponibilités</NuxtLink>
          <NuxtLink :to="{ path: '/pro/baux/nouveau', query: property.units[0] ? { unitId: property.units[0].id } : {} }" class="inline-flex items-center rounded-pill border border-ok-border bg-white px-3.5 py-2 text-[14px] font-bold text-green-900">Créer un bail</NuxtLink>
        </div>
      </div>

      <p v-if="flash" class="mb-4.5 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">{{ flash }}</p>

      <DataColumns>
        <!-- 1. Le bien : où il est, s'il est visible, et ce qu'on peut y faire. -->
        <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="flex flex-wrap items-start gap-x-4.5 gap-y-4">
            <div class="flex min-w-0 flex-[1_1_300px] items-start gap-4">
              <button type="button" class="grid h-[76px] w-[96px] flex-none cursor-pointer place-items-center overflow-hidden rounded-md bg-sand-200 sm:h-[96px] sm:w-[128px]" aria-label="Voir les photos" @click="showPhotos = true">
                <img v-if="coverUrl" :src="coverUrl" alt="" class="h-full w-full object-cover">
                <ImageOff v-else class="h-6 w-6 text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
              </button>
              <div class="min-w-0 flex-1">
                <h2 class="m-0 font-display text-[21px] font-bold leading-tight tracking-[-.02em] [overflow-wrap:anywhere] sm:text-[24px]">{{ property.name }}</h2>
                <p class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">{{ [property.address, property.neighborhood?.name, property.city?.name].filter(Boolean).join(', ') || 'Adresse non renseignée' }}</p>
                <p class="mb-0 mt-1 text-[15px]">
                  <strong :class="listing === 'online' ? 'text-ok-fg' : listing === 'incomplete' ? 'text-warn-fg' : ''">{{ LISTING_LABEL[listing] }}</strong><span class="text-[var(--text-muted)]"> : {{ LISTING_HINT[listing] }}.</span>
                </p>
                <p v-if="property.status === 'maintenance' || !property.is_publicly_listed || reviewStats?.count" class="mb-0 mt-1 text-[14px] text-[var(--text-muted)]">
                  {{ [property.status === 'maintenance' ? PROPERTY_STATUS_LABEL.maintenance : '', property.is_publicly_listed ? '' : 'Pas affiché sur votre vitrine', reviewStats?.count ? `Noté ${reviewStats.average.toFixed(1).replace('.', ',')} sur 5 (${reviewStats.count} avis)` : ''].filter(Boolean).join(' · ') }}
                </p>
              </div>
            </div>
            <div class="flex w-full items-center gap-1.5 sm:w-auto">
              <CoreButton tone="secondary" class="inline-flex flex-1 items-center justify-center gap-1.5 sm:flex-none" @click="openEditProperty('form')">
                <Lock v-if="!canAct" class="h-3.5 w-3.5" :stroke-width="1.9" aria-hidden="true" /><Pencil v-else class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Modifier
              </CoreButton>
              <CoreActionMenu :items="propertyMenu" :label="`Autres actions pour ${property.name}`" @select="askDeleteProperty" />
            </div>
          </div>

          <CoreInlineConfirm
            v-if="confirmDeleteProperty"
            class="mt-4"
            tone="danger"
            :message="`Supprimer «\u00a0${property.name}\u00a0» ? Ses ${property.units.length} logement${property.units.length > 1 ? 's' : ''}, ses photos et ses tarifs disparaissent de la plateforme. C'est définitif.`"
            confirm-label="Supprimer"
            :loading="deletingProperty"
            @confirm="deleteProperty"
            @cancel="confirmDeleteProperty = false"
          />
          <p v-if="deletePropertyError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ deletePropertyError }}</p>

          <div v-if="!savedGps" class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-sand-200 pt-3">
            <p class="m-0 min-w-0 flex-[1_1_240px] text-[14px] text-warn-fg"><strong>{{ storedGpsInvalid ? 'Position incorrecte.' : 'Pas encore sur la carte.' }}</strong> Les locataires ne voient qu'une zone approximative.</p>
            <button type="button" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700" @click="openEditProperty('map')"><Lock v-if="!canAct" class="h-3.5 w-3.5" :stroke-width="1.9" aria-hidden="true" /><MapPin v-else class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Placer sur la carte</button>
          </div>
        </section>

        <!-- 2. Les logements : une action visible, les autres dans « … ». -->
        <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div>
              <h2 class="m-0 text-[18px] font-bold">Logements</h2>
              <p v-if="property.units.length > 1" class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ unitsSummary(property.units) }}<template v-if="revenue"> · {{ formatFcfaShort(revenue) }} / mois</template></p>
            </div>
            <CoreButton v-if="property.units.length" size="sm" class="inline-flex items-center gap-1.5" @click="openAddUnit"><Lock v-if="!canAct" class="h-3.5 w-3.5" :stroke-width="1.9" aria-hidden="true" /><Plus v-else class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Ajouter un logement</CoreButton>
          </div>
          <ProEmptyPanel v-if="!property.units.length" compact :icon="DoorOpen" title="Aucun logement" text="Le bien n'apparaît pas dans la recherche tant qu'il n'a pas au moins un logement avec un prix.">
            <CoreButton class="inline-flex items-center gap-1.5" @click="openAddUnit"><Lock v-if="!canAct" class="h-3.5 w-3.5" :stroke-width="1.9" />Ajouter un logement</CoreButton>
          </ProEmptyPanel>
          <ul v-else class="m-0 mt-2 list-none p-0">
            <li v-for="u in property.units" :key="u.id" class="border-b border-sand-200 py-3.5 last:border-b-0 last:pb-0">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div class="min-w-0 flex-[1_1_200px]">
                  <p class="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] font-bold">{{ u.name }}<CoreBadge :tone="UNIT_STATUS_TONE[u.unit_status] ?? 'neutral'">{{ UNIT_STATUS_LABEL[u.unit_status] ?? 'Statut inconnu' }}</CoreBadge></p>
                  <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]"><span class="font-mono font-bold text-[var(--text-primary)]">{{ unitPriceLabel(u) }}</span><template v-if="unitDetails(u)"> · {{ unitDetails(u) }}</template></p>
                </div>
                <div class="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
                  <NuxtLink v-if="unitAction(u)" :to="unitAction(u)!.to" class="inline-flex min-h-11 items-center text-[15px] font-bold text-green-700 sm:px-2.5">{{ unitAction(u)!.label }}</NuxtLink>
                  <CoreActionMenu class="max-sm:ml-auto" :items="unitMenu(u)" :label="`Autres actions pour ${u.name}`" @select="onUnitAction($event, u)" />
                </div>
              </div>
              <CoreInlineConfirm
                v-if="confirmUnitId === u.id"
                class="mt-3"
                tone="danger"
                :message="`Supprimer «\u00a0${u.name}\u00a0» et ses tarifs ? C'est définitif.`"
                confirm-label="Supprimer"
                :loading="deletingUnit"
                @confirm="deleteUnit"
                @cancel="confirmUnitId = null"
              />
              <p v-if="unitActionError?.id === u.id" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">{{ unitActionError.text }}</p>
            </li>
          </ul>
        </section>

        <template #side>
          <!-- 3. Photos et alentours : on voit ici, on modifie dans une fenêtre. -->
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <div class="flex items-center justify-between gap-3">
              <h2 class="m-0 text-[18px] font-bold">Photos <span v-if="sortedMedia.length" class="font-normal text-[var(--text-muted)]">({{ sortedMedia.length }})</span></h2>
              <button type="button" class="min-h-11 text-[15px] font-bold text-green-700" @click="showPhotos = true">{{ sortedMedia.length ? 'Modifier' : 'Ajouter' }}</button>
            </div>
            <p v-if="!sortedMedia.length" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">Aucune photo : l'annonce s'affiche sans image.</p>
            <button v-else type="button" class="mt-2 grid w-full cursor-pointer grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-3" aria-label="Voir et modifier les photos" @click="showPhotos = true">
              <img v-for="m in sortedMedia.slice(0, PHOTOS_SHOWN)" :key="m.id" :src="m.url" alt="" loading="lazy" class="aspect-[4/3] w-full rounded-sm bg-sand-200 object-cover">
            </button>
          </section>

          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <div class="flex items-center justify-between gap-3">
              <h2 class="m-0 text-[18px] font-bold">Alentours</h2>
              <button v-if="poiState === 'success'" type="button" class="min-h-11 text-[15px] font-bold text-green-700" @click="showPois = true">{{ pois.length ? 'Modifier' : 'Ajouter' }}</button>
            </div>
            <p v-if="poiState === 'error'" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">Les alentours n'ont pas pu se charger. <button type="button" class="min-h-11 font-bold text-green-700" @click="loadPois">Réessayer</button></p>
            <p v-else-if="poiState === 'success' && !pois.length" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">Marché, école, mosquée, bar : dites ce qu'il y a autour, les locataires y sont attentifs.</p>
            <p v-else-if="pois.length" class="mb-0 mt-1 text-[15px] leading-relaxed">{{ pois.map(poiText).join(' · ') }}</p>
          </section>
        </template>
      </DataColumns>

      <ProPropertyEditModal v-if="editingProperty" :property="property" :focus-map="editingProperty === 'map'" @close="editingProperty = false" @saved="onPropertySaved" />
      <ProPropertyPhotosModal v-if="showPhotos" :property="property" @close="showPhotos = false" @changed="load" />
      <ProPropertyPoisModal v-if="showPois" :property-id="property.id" :pois="pois" @close="showPois = false" @changed="loadPois" />
      <ProUniteModal v-if="showAddUnit" :property-id="property.id" :property-name="property.name" @close="showAddUnit = false" @created="onUnitCreated" />
      <ProUniteModal v-if="editingUnit" :property-id="property.id" :property-name="property.name" :unit="editingUnit" @close="editingUnit = null" @updated="onUnitUpdated" />
    </template>
  </div>
</template>
