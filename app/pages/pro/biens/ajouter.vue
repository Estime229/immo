<script setup lang="ts">
import { BedDouble, Check, ImagePlus, KeyRound, MapPin, Moon, Repeat2, SlidersHorizontal, X } from '@lucide/vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { UPLOAD_HINT, prepareUpload } from '~/utils/uploadFile'
import type { GeoPoint } from '~/utils/geo'
import {
  PROPERTY_CHARACTERISTICS, RENTAL_CHOICES, defaultListingNames, imagesPayload, rentalSetup, validateMonths, validateRentalPrices,
  type RentalChoice
} from '~/utils/propertyForm'
import { photoRemovalWarning } from '~/utils/proProperties'

definePageMeta({ layout: 'pro' })

const propertiesApi = useLandlordPropertiesApi()
const pricingApi = useUnitPricingApi()
const searchApi = usePropertySearchApi()
const refData = useReferenceData()

/** Pas encore vérifié : on prépare quand même son bien, l'API le cache aux locataires jusqu'à la validation. */
const { canAct } = useVerification()

/**
 * Publication en version courte (audit « utilisateur le moins instruit », #9) : trois étapes au lieu de cinq.
 * Obligatoire : comment le logement se loue, son prix, son type, sa ville, et 5 photos. Le reste (noms,
 * adresse, surface, eau, compteur, équipements, frais…) est dans des fenêtres ouvertes par des tuiles, avec des
 * valeurs par défaut, et se complète aussi plus tard depuis la fiche du bien.
 */
const STEP_LABELS = ['Le logement', 'Photos', 'Mise en ligne']
const STEP_HINTS = computed(() => [
  'Comment il se loue, son prix et où il se trouve. Le reste est facultatif.',
  'Prenez-les avec votre téléphone : 5 photos minimum.',
  'Les conditions habituelles sont déjà remplies : vérifiez-les, puis ' + (canAct.value ? 'mettez en ligne.' : 'enregistrez votre bien.')
])
const showPlaceDetails = ref(false)
const showUnitDetails = ref(false)
const showConditionDetails = ref(false)
const RENTAL_ICONS = { mois: KeyRound, nuit: Moon, les_deux: Repeat2 }

const step = ref(1)
const hint = computed(() => STEP_HINTS.value[step.value - 1])

function formatError(e: unknown, fallback: string) {
  return e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
}

/* ---- Étape 1 : le bien (créé à la première validation, mis à jour ensuite — plus de doublon en revenant en arrière) ---- */
const name = ref('')
const buildingType = ref('')
const cityId = ref('')
const neighborhoodId = ref('')
const address = ref('')
/** Position choisie sur la carte. Une fois envoyée, elle ne peut plus être effacée (l'API renvoie 500 sur `null`), seulement déplacée. */
const gps = ref<GeoPoint | null>(null)
const gpsSaved = ref(false)
const description = ref('')
const characteristics = ref<Record<string, boolean>>({})
const onVitrine = ref(true)
const propertyId = ref<string | null>(null)
const step1Error = ref('')
const step1Loading = ref(false)

/* ---- Reprise après un rechargement (`?id=`) ---- */
const route = useRoute()
const router = useRouter()
/** Étape où l'assistant a repris le bien (message affiché tant qu'on y reste). Un rechargement ne recrée plus de doublon ni ne perd les photos. */
const resumedAt = ref<number | null>(null)
const resumeError = ref('')
/**
 * Prix, type et nom du logement ne sont enregistrés qu'à la mise en ligne (le logement est créé à la
 * dernière étape) : gardés dans la session de l'onglet pour survivre à un rechargement.
 */
function draftKey(id: string) {
  return `ekaaro-ajouter-${id}`
}
interface UnitDraft { step: number; rentalChoice: RentalChoice; monthlyPrice: string; nightlyPrice: string; unitTypeId: string; unitName: string }
/** Pendant la reprise, les champs se remplissent un à un : ne pas écraser le brouillon avec un état partiel. */
let restoring = false
function saveUnitDraft() {
  if (!import.meta.client || !propertyId.value || restoring) return
  const draft: UnitDraft = { step: step.value, rentalChoice: rentalChoice.value, monthlyPrice: monthlyPrice.value, nightlyPrice: nightlyPrice.value, unitTypeId: unitTypeId.value, unitName: unitName.value }
  try { sessionStorage.setItem(draftKey(propertyId.value), JSON.stringify(draft)) } catch { /* stockage plein ou refusé : la reprise repartira de l'étape 1 */ }
}
function readUnitDraft(id: string): UnitDraft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(id))
    return raw ? JSON.parse(raw) as UnitDraft : null
  } catch {
    return null
  }
}
async function resumeDraft() {
  const id = typeof route.query.id === 'string' ? route.query.id : ''
  if (!id) return
  const draft = readUnitDraft(id)
  restoring = true
  try {
    const p = await searchApi.fetchById(id)
    // Logement déjà créé : l'assistant est allé au bout, la suite se fait depuis la fiche.
    if (p.units?.length) {
      await navigateTo({ path: '/pro/biens/fiche', query: { id } }, { replace: true })
      return
    }
    propertyId.value = p.id
    name.value = p.name ?? ''
    buildingType.value = p.building_type || buildingType.value
    address.value = p.address ?? ''
    description.value = p.description?.fr ?? ''
    onVitrine.value = p.is_publicly_listed
    characteristics.value = Object.fromEntries(Object.entries(p.characteristics ?? {}).filter(([, v]) => v === true)) as Record<string, boolean>
    if (p.gps_latitude && p.gps_longitude) {
      gps.value = { lat: Number(p.gps_latitude), lng: Number(p.gps_longitude) }
      gpsSaved.value = true
    }
    if (p.city_id) {
      cityId.value = p.city_id
      await nextTick() // laisse `watch(cityId)` vider le quartier avant de le remettre
      neighborhoodId.value = p.neighborhood_id ?? ''
    }
    photos.value = [...p.media].sort((x, y) => Number(!!y.is_primary) - Number(!!x.is_primary)).map(m => ({ id: m.id, url: m.url, is_primary: !!m.is_primary }))
    if (draft) {
      rentalChoice.value = draft.rentalChoice
      monthlyPrice.value = draft.monthlyPrice
      nightlyPrice.value = draft.nightlyPrice
      unitTypeId.value = draft.unitTypeId || unitTypeId.value
      unitName.value = draft.unitName
      step.value = Math.min(Math.max(draft.step, 1), STEP_LABELS.length)
    }
    resumedAt.value = step.value
  } catch {
    resumeError.value = "Le bien commencé n'a pas pu être rechargé : il reste dans vos biens, d'où vous pourrez le compléter."
  } finally {
    // Après le passage des observateurs déclenchés par la reprise.
    await nextTick()
    restoring = false
  }
}

/* ---- Référentiels ---- */
const propertyTypes = ref<{ code: string; label: string }[]>([])
const cities = ref<{ id: string; name: string }[]>([])
const neighborhoods = ref<{ id: string; name: string }[]>([])
const unitTypes = ref<{ id: string; label: string }[]>([])
const waterOptions = ref<{ code: string; label: string }[]>([])
const meterOptions = ref<{ code: string; label: string }[]>([])
const furnishedOptions = ref<{ code: string; label: string }[]>([])
const featureOptions = ref<{ code: string; label: string }[]>([])
const refsReady = ref(false)
onMounted(async () => {
  const [pt, c, ut, w, m, f, feat] = await Promise.all([
    refData.fetchRef('PROPERTY_TYPE'), refData.fetchCities(), refData.fetchRef('UNIT_TYPE'), refData.fetchRef('WATER_SOURCE'),
    refData.fetchRef('METER_TYPE'), refData.fetchRef('FURNISHED_LEVEL'), refData.fetchRef('FEATURE')
  ])
  propertyTypes.value = pt.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
  cities.value = c
  unitTypes.value = ut.map(e => ({ id: e.id, label: e.labels.fr ?? e.code }))
  waterOptions.value = w.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
  meterOptions.value = m.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
  furnishedOptions.value = f.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
  featureOptions.value = feat.map(e => ({ code: e.code, label: e.labels.fr ?? e.code }))
  // Rien de présélectionné : la première ville de la liste partait en ligne quand on oubliait le champ.
  await resumeDraft()
  refsReady.value = true
})
const cityName = computed(() => cities.value.find(c => c.id === cityId.value)?.name ?? null)
watch(cityId, async id => {
  neighborhoodId.value = ''
  neighborhoods.value = id ? await refData.fetchNeighborhoods(id) : []
})

/** Noms proposés quand la personne n'en saisit pas (l'API en exige un pour le bien et pour le logement). */
const defaultNames = computed(() => defaultListingNames({
  unitType: unitTypes.value.find(t => t.id === unitTypeId.value)?.label,
  neighborhood: neighborhoods.value.find(n => n.id === neighborhoodId.value)?.name,
  city: cityName.value
}))

function propertyPayload() {
  return {
    name: name.value.trim() || defaultNames.value.property,
    building_type: buildingType.value,
    city_id: cityId.value,
    neighborhood_id: neighborhoodId.value || undefined,
    address: address.value.trim() || undefined,
    ...(gps.value ? { gps_latitude: gps.value.lat, gps_longitude: gps.value.lng } : {}),
    description: description.value.trim() ? { fr: description.value.trim() } : undefined,
    characteristics: { ...characteristics.value },
    is_publicly_listed: onVitrine.value
  }
}

async function submitStep1() {
  const missing = step3Error.value ?? (!buildingType.value ? 'Choisissez le type de bâtiment.' : !cityId.value ? 'Choisissez la ville.' : null)
  if (missing) {
    step1Error.value = missing
    return
  }
  step1Loading.value = true
  step1Error.value = ''
  try {
    if (propertyId.value) {
      await propertiesApi.update(propertyId.value, propertyPayload())
    } else {
      const created = await propertiesApi.create(propertyPayload())
      propertyId.value = created.id
      // Un rechargement reprend ce bien au lieu d'en créer un second (`resumeDraft`).
      await router.replace({ query: { ...route.query, id: created.id } })
    }
    if (gps.value) gpsSaved.value = true
    step.value = 2
  } catch (e) {
    step1Error.value = formatError(e, 'La création a échoué.')
  } finally {
    step1Loading.value = false
  }
}

/* ---- Étape 2 : photos (compressées, retirables, principale au choix) ---- */
const photos = ref<{ id: string; url: string; is_primary: boolean }[]>([])
const uploading = ref(false)
const uploadError = ref('')
/** Envoi en cours : « 2 / 5 » quand plusieurs photos sont choisies d'un coup. */
const uploadProgress = ref<{ done: number; total: number } | null>(null)
/** Plusieurs photos d'un coup, envoyées une par une : une photo refusée n'arrête pas les autres. */
async function addPhotos(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  const id = propertyId.value
  if (!files.length || !id) return
  uploading.value = true
  uploadError.value = ''
  uploadProgress.value = { done: 0, total: files.length }
  const errors: string[] = []
  for (const file of files) {
    try {
      const ready = await prepareUpload(file)
      if (ready.error !== null) {
        errors.push(ready.error)
        continue
      }
      const uploaded = await propertiesApi.uploadImage(ready.file)
      const media = await propertiesApi.addMedia(id, uploaded.url, { isPrimary: photos.value.length === 0, rank: photos.value.length + 1 })
      photos.value.push({ id: media.id, url: uploaded.url, is_primary: photos.value.length === 0 })
    } catch (e2) {
      errors.push(formatError(e2, "L'envoi a échoué."))
    } finally {
      uploadProgress.value = { done: uploadProgress.value.done + 1, total: files.length }
    }
  }
  if (errors.length) {
    uploadError.value = files.length === 1
      ? errors[0]!
      : `${errors.length === 1 ? 'Une photo n\'a' : `${errors.length} photos n'ont`} pas pu être ajoutée${errors.length > 1 ? 's' : ''} : ${errors[0]}`
  }
  uploading.value = false
  uploadProgress.value = null
}
/** Retirer une photo se confirme sur place (5 au minimum pour publier). */
const confirmPhotoId = ref<string | null>(null)
const photoBusy = ref(false)
const removalWarning = computed(() => photoRemovalWarning(photos.value.length))
async function changePhotos(change: { removeId?: string; primaryId?: string }) {
  if (!propertyId.value) return
  uploadError.value = ''
  photoBusy.value = true
  const images = imagesPayload(photos.value, change)
  try {
    await propertiesApi.update(propertyId.value, { images })
    // L'API recrée les lignes média (nouveaux id) : on relit plutôt que de deviner.
    const fresh = await searchApi.fetchById(propertyId.value)
    photos.value = [...fresh.media].sort((x, y) => Number(!!y.is_primary) - Number(!!x.is_primary)).map(m => ({ id: m.id, url: m.url, is_primary: !!m.is_primary }))
    confirmPhotoId.value = null
  } catch (e) {
    uploadError.value = formatError(e, 'La modification des photos a échoué.')
  } finally {
    photoBusy.value = false
  }
}

/* ---- Étape 3 : le logement ---- */
const unitName = ref('')
const unitTypeId = ref('')
const surface = ref('')
const bedrooms = ref('')
const bathrooms = ref('')
const furnishedLevel = ref('')
const waterSource = ref('')
const meterType = ref('')
const features = ref<string[]>([])
const unitDescription = ref('')
const rentalChoice = ref<RentalChoice>('mois')
const monthlyPrice = ref('')
const nightlyPrice = ref('')
const hasMonthly = computed(() => rentalChoice.value !== 'nuit')
const hasNightly = computed(() => rentalChoice.value !== 'mois')

/** Le message d'erreur de l'étape 1 disparaît dès qu'on corrige un champ. */
watch([rentalChoice, monthlyPrice, nightlyPrice, unitTypeId, buildingType, cityId], () => { step1Error.value = '' })

function toggleFeature(code: string) {
  features.value = features.value.includes(code) ? features.value.filter(c => c !== code) : [...features.value, code]
}

/* ---- Étape 4 : conditions ---- */
const fraisDossier = ref('')
const cautionMonths = ref('2')
const avanceMonths = ref('1')
const bookingRetentionPercentage = ref('')
const requiresBookingInventory = ref(false)

/* ---- Étape 5 : publication ---- */
const availableFrom = ref('')

/** 5 photos minimum : une annonce sans photo (ou presque) recevait bien moins de demandes — plus optionnel. */
const MIN_PHOTOS = 5
const step2Error = computed(() => photos.value.length < MIN_PHOTOS ? `Ajoutez au moins ${MIN_PHOTOS} photos (${photos.value.length}/${MIN_PHOTOS} pour l'instant).` : null)

const step3Error = computed(() => {
  if (!unitTypeId.value) return 'Choisissez le type de logement.'
  return validateRentalPrices(rentalChoice.value, monthlyPrice.value, nightlyPrice.value)
})
const step4Error = computed(() => {
  if (!hasMonthly.value) {
    const r = Number(bookingRetentionPercentage.value || 0)
    return r < 0 || r > 100 ? 'La retenue de garantie doit être comprise entre 0 et 100 %.' : null
  }
  return validateMonths('Caution', cautionMonths.value) ?? validateMonths('Avance', avanceMonths.value)
})
const showStepError = ref(false)

const finalLoading = ref(false)
const finalError = ref('')
const pricingWarning = ref('')
async function submitUnit() {
  if (!propertyId.value) return
  if (step3Error.value) { step.value = 1; step1Error.value = step3Error.value; return }
  if (step2Error.value) { step.value = 2; showStepError.value = true; return }
  if (step4Error.value) { showConditionDetails.value = true; showStepError.value = true; return }
  finalLoading.value = true
  finalError.value = ''
  const setup = rentalSetup(rentalChoice.value, Number(monthlyPrice.value) || null, Number(nightlyPrice.value) || null)
  let unitId: string
  try {
    const unit = await propertiesApi.createUnit(propertyId.value, {
      ref_type_id: unitTypeId.value,
      name: unitName.value.trim() || defaultNames.value.unit,
      price: setup.price,
      min_duration_days: setup.min_duration_days,
      characteristics: setup.characteristics,
      surface_m2: surface.value ? Number(surface.value) : undefined,
      bedrooms_count: bedrooms.value ? Number(bedrooms.value) : undefined,
      bathrooms_count: bathrooms.value ? Number(bathrooms.value) : undefined,
      furnished_level: furnishedLevel.value || undefined,
      water_source: waterSource.value || undefined,
      meter_type: meterType.value || undefined,
      features: features.value.length ? features.value : undefined,
      description: unitDescription.value.trim() ? { fr: unitDescription.value.trim() } : undefined,
      frais_dossier: hasMonthly.value && fraisDossier.value ? Number(fraisDossier.value) : undefined,
      caution_months: hasMonthly.value && cautionMonths.value ? Number(cautionMonths.value) : undefined,
      avance_months: hasMonthly.value && avanceMonths.value ? Number(avanceMonths.value) : undefined,
      available_from: availableFrom.value || undefined,
      requires_booking_inventory: hasNightly.value ? requiresBookingInventory.value : undefined,
      booking_retention_percentage: hasNightly.value && bookingRetentionPercentage.value ? Number(bookingRetentionPercentage.value) : undefined
    })
    unitId = unit.id
  } catch (e) {
    finalError.value = formatError(e, "La création du logement a échoué.")
    finalLoading.value = false
    return
  }
  /**
   * `POST .../units` ignore silencieusement `features` — vérifié en direct : la réponse de
   * création n'a même pas la clé `resolved_features`, alors qu'un `PATCH` immédiatement après
   * l'applique correctement (confirmé par `resolved_features` peuplé dans SA réponse à lui).
   * Sans ce correctif, les équipements cochés à la création étaient perdus sans avertissement.
   */
  if (features.value.length) {
    try {
      await propertiesApi.updateUnit(propertyId.value, unitId, { features: features.value })
    } catch {
      pricingWarning.value = "Le logement est créé, mais les équipements n'ont pas pu être enregistrés. Ajoutez-les depuis la fiche du bien."
    }
  }
  // Grille tarifaire : c'est elle qui range l'annonce « à la nuit » / « au mois » dans la recherche.
  const failed: string[] = []
  for (const row of setup.pricing) {
    try {
      await pricingApi.createPricing(unitId, row)
    } catch {
      failed.push(row.billing_frequency === 'daily' ? 'à la nuit' : 'au mois')
    }
  }
  finalLoading.value = false
  if (failed.length) {
    const tariffMsg = `le tarif ${failed.join(' et ')} n'a pas pu être enregistré`
    pricingWarning.value = pricingWarning.value
      ? `Le logement est créé, mais ${tariffMsg}, et les équipements n'ont pas pu être enregistrés non plus. Ajoutez-les depuis «\u00a0Tarifs et disponibilités\u00a0» et la fiche du bien.`
      : `Le logement est créé, mais ${tariffMsg}. Ajoutez-le depuis «\u00a0Tarifs et disponibilités\u00a0».`
    return
  }
  if (pricingWarning.value) return
  try { sessionStorage.removeItem(draftKey(propertyId.value)) } catch { /* sans effet */ }
  await navigateTo({ path: '/pro/biens/fiche', query: { id: propertyId.value, created: '1' } })
}

/* ---- Ce que montrent les tuiles une fois leur fenêtre remplie ---- */
const positionSummary = computed(() => [gps.value ? 'Placé sur la carte' : '', address.value.trim()].filter(Boolean).join(' · '))
const detailsSummary = computed(() => {
  const parts = [
    bedrooms.value && `${bedrooms.value} ch.`,
    surface.value && `${surface.value} m²`,
    furnishedOptions.value.find(o => o.code === furnishedLevel.value)?.label,
    features.value.length && `${features.value.length} équipement${features.value.length > 1 ? 's' : ''}`
  ].filter(Boolean)
  if (parts.length) return parts.join(' · ')
  const other = [name.value, unitName.value, unitDescription.value, bathrooms.value, waterSource.value, meterType.value].some(v => String(v).trim())
    || Object.values(characteristics.value).some(Boolean)
  return other ? 'Détails ajoutés' : ''
})
const conditionsSummary = computed(() => [
  hasMonthly.value ? `Caution ${cautionMonths.value || 0} mois · avance ${avanceMonths.value || 0} mois` : '',
  hasNightly.value && Number(bookingRetentionPercentage.value) > 0 ? `retenue ${bookingRetentionPercentage.value} %` : ''
].filter(Boolean).join(' · '))

function next() {
  showStepError.value = false
  if (step.value === 1) { submitStep1(); return }
  if (step.value === 2 && step2Error.value) { showStepError.value = true; return }
  if (step.value === 3) { submitUnit(); return }
  step.value = Math.min(STEP_LABELS.length, step.value + 1)
}
function prev() {
  showStepError.value = false
  step.value = Math.max(1, step.value - 1)
}
watch([step, rentalChoice, monthlyPrice, nightlyPrice, unitTypeId, unitName, propertyId], saveUnitDraft)
const nextLabel = computed(() => {
  if (step.value === 1) return step1Loading.value ? 'Enregistrement…' : 'Continuer'
  if (step.value === 3) return canAct.value ? (finalLoading.value ? 'Mise en ligne…' : 'Mettre en ligne') : finalLoading.value ? 'Enregistrement…' : 'Enregistrer mon bien'
  return 'Étape suivante'
})
const currentStepError = computed(() => {
  if (!showStepError.value) return null
  return step.value === 2 ? step2Error.value : step.value === 3 ? step4Error.value : null
})

/* ---- Options des listes (FormsSelect) ---- */
const toOptions = (list: { code: string; label: string }[]) => list.map(o => ({ value: o.code, label: o.label }))
const propertyTypeOptions = computed(() => toOptions(propertyTypes.value))
const cityOptions = computed(() => cities.value.map(c => ({ value: c.id, label: c.name })))
const neighborhoodOptions = computed(() => neighborhoods.value.map(n => ({ value: n.id, label: n.name })))
const unitTypeOptions = computed(() => unitTypes.value.map(t => ({ value: t.id, label: t.label })))
const furnishedSelect = computed(() => toOptions(furnishedOptions.value))
const waterSelect = computed(() => toOptions(waterOptions.value))
const meterSelect = computed(() => toOptions(meterOptions.value))
const progress = computed(() => `${Math.round((step.value / STEP_LABELS.length) * 100)}%`)

const summary = computed(() => {
  const parts: string[] = []
  if (hasMonthly.value && monthlyPrice.value) parts.push(`${formatFcfa(Number(monthlyPrice.value))} / mois`)
  if (hasNightly.value && nightlyPrice.value) parts.push(`${formatFcfa(Number(nightlyPrice.value))} / nuit`)
  return parts.join(' · ')
})
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <ProVisibilityNotice class="mb-4.5" />

    <div class="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <!-- Mobile et tablette : barre de progression compacte, le formulaire reste en haut de l'écran -->
      <div class="rounded-card bg-white shadow-soft px-5 py-3.5 lg:hidden">
        <div class="flex items-baseline justify-between gap-3">
          <p class="m-0 text-[15px] font-bold">{{ STEP_LABELS[step - 1] }}</p>
          <p class="m-0 text-[13px] text-[var(--text-faint)]">Étape <span class="font-mono">{{ step }}</span> sur <span class="font-mono">{{ STEP_LABELS.length }}</span></p>
        </div>
        <div class="mt-2.5 h-1.5 overflow-hidden rounded-pill bg-sand-200">
          <div class="h-full rounded-pill bg-green-600 transition-[width] duration-[var(--duration-base)]" :style="{ width: progress }" />
        </div>
      </div>

      <!-- Ordinateur : sommaire des étapes -->
      <nav aria-label="Étapes" class="hidden rounded-card bg-white shadow-soft p-4 lg:sticky lg:top-[94px] lg:block">
        <button
          v-for="(label, i) in STEP_LABELS"
          :key="label"
          type="button"
          class="flex w-full items-center gap-2.5 rounded-md p-2.5 text-left disabled:cursor-not-allowed"
          :class="step === i + 1 ? 'bg-green-50' : 'bg-transparent hover:bg-sand-100'"
          :disabled="i + 1 > step && !propertyId"
          :aria-current="step === i + 1 ? 'step' : undefined"
          @click="(i + 1 <= step || propertyId) && (step = i + 1)"
        >
          <span class="grid h-6 w-6 flex-none place-items-center rounded-pill font-mono text-[13px] font-black" :class="step >= i + 1 ? 'bg-green-600 text-white' : 'bg-sand-300 text-[var(--text-faint)]'">
            <Check v-if="step > i + 1" class="h-3.5 w-3.5" :stroke-width="2.4" /><template v-else>{{ i + 1 }}</template>
          </span>
          <span class="text-[14px] font-semibold" :class="step === i + 1 ? 'text-green-800' : 'text-[var(--text-secondary)]'">{{ label }}</span>
        </button>
        <div class="my-3 h-px bg-sand-200" />
        <p class="m-0 px-1 text-[13px] text-[var(--text-faint)]">{{ propertyId ? 'Bien enregistré · étape' : 'Étape' }} <span class="font-mono">{{ step }} / {{ STEP_LABELS.length }}</span></p>
      </nav>

      <section class="rounded-card bg-white shadow-soft p-5.5">
        <h2 class="m-0 hidden text-[16px] font-bold lg:block">{{ STEP_LABELS[step - 1] }}</h2>
        <p class="mb-5 mt-0 text-[15px] text-[var(--text-muted)] lg:mt-1">{{ hint }}</p>
        <p v-if="resumedAt === step" class="mb-4 mt-0 rounded-md border border-info-border bg-info-bg px-3.5 py-2.5 text-[14px] leading-[1.5] text-info-fg-deep">
          Vous reprenez le bien commencé : ses informations et ses photos sont conservées.
        </p>
        <p v-else-if="resumeError" class="mb-4 mt-0 rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-[14px] leading-[1.5] text-warn-fg-deep" role="alert">
          {{ resumeError }} <NuxtLink to="/pro/biens" class="font-bold underline">Mes biens</NuxtLink>
        </p>

        <div v-if="step === 1" class="flex flex-col gap-4">
          <p v-if="step1Error" class="m-0 rounded-md border border-danger-border bg-danger-bg px-3.5 py-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ step1Error }}</p>
          <div>
            <p class="mb-2 mt-0 text-[14px] font-bold">Ce logement se loue</p>
            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                v-for="r in RENTAL_CHOICES"
                :key="r.key"
                type="button"
                :aria-pressed="rentalChoice === r.key"
                class="flex min-h-12 items-center gap-3 rounded-2xl border p-3.5 text-left"
                :class="rentalChoice === r.key ? 'border-green-600 bg-green-50 ring-1 ring-green-600' : 'border-[var(--border-default)] bg-white'"
                @click="rentalChoice = r.key"
              >
                <span class="grid h-10 w-10 flex-none place-items-center rounded-full" :class="rentalChoice === r.key ? 'bg-green-700 text-white' : 'bg-sand-100 text-[var(--text-secondary)]'">
                  <component :is="RENTAL_ICONS[r.key]" class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" />
                </span>
                <span class="min-w-0">
                  <span class="block text-[16px] font-bold">{{ r.label }}</span>
                  <span class="block text-[13px] leading-[1.35] text-[var(--text-muted)]">{{ r.hint }}</span>
                </span>
              </button>
            </div>
          </div>

          <fieldset class="m-0 border-0 border-t border-solid border-[var(--border-subtle)] p-0 pt-4">
            <legend class="float-left mb-3 w-full p-0 font-display text-[17px] font-bold">Le prix et le logement</legend>
            <div class="clear-both grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormsMoneyInput v-if="hasMonthly" v-model="monthlyPrice" label="Loyer par mois" :class="hasNightly ? '' : 'sm:col-span-2'" />
              <FormsMoneyInput v-if="hasNightly" v-model="nightlyPrice" label="Prix par nuit" :class="hasMonthly ? '' : 'sm:col-span-2'" />
              <FormsSelect v-model="unitTypeId" label="Type de logement" placeholder="Choisir" :options="unitTypeOptions" class="[&_select]:w-full [&_select]:rounded-md" />
              <FormsSelect v-model="buildingType" label="Type de bâtiment" placeholder="Choisir" :options="propertyTypeOptions" class="[&_select]:w-full [&_select]:rounded-md" />
            </div>
          </fieldset>

          <fieldset class="m-0 border-0 border-t border-solid border-[var(--border-subtle)] p-0 pt-4">
            <legend class="float-left mb-3 w-full p-0 font-display text-[17px] font-bold">L'emplacement</legend>
            <div class="clear-both grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormsSelect v-model="cityId" label="Ville" placeholder="Choisir" :options="cityOptions" class="[&_select]:w-full [&_select]:rounded-md" />
              <FormsSelect v-model="neighborhoodId" label="Quartier (facultatif)" placeholder="Non précisé" :options="neighborhoodOptions" class="[&_select]:w-full [&_select]:rounded-md" />
            </div>
          </fieldset>

          <div class="border-t border-[var(--border-subtle)] pt-4">
            <p class="mb-3 mt-0 font-display text-[17px] font-bold">En plus <span class="font-body text-[14px] font-semibold text-[var(--text-faint)]">· facultatif</span></p>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormsTile :icon="MapPin" title="Position et adresse" empty-text="Les locataires voient le bien au bon endroit." :summary="positionSummary" @click="showPlaceDetails = true" />
              <FormsTile :icon="BedDouble" title="Détails du logement" empty-text="Chambres, surface, eau, équipements, description." :summary="detailsSummary" @click="showUnitDetails = true" />
            </div>
          </div>

          <CoreModal :open="showPlaceDetails" title="Position et adresse" width="640px" @close="showPlaceDetails = false">
            <div class="flex flex-col gap-3.5">
            <MapPicker v-model="gps" :city-name="cityName" :clearable="!gpsSaved" />
            <FormsInput v-model="address" label="Adresse (facultatif)" placeholder="Rue 12.45, Fidjrossè" />
            </div>
            <template #footer><CoreButton class="w-full" @click="showPlaceDetails = false">Valider</CoreButton></template>
          </CoreModal>

          <CoreModal :open="showUnitDetails" title="Détails du logement" width="640px" @close="showUnitDetails = false">
            <div class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormsInput v-model="name" label="Nom du bien" :placeholder="defaultNames.property" />
              <FormsInput v-model="unitName" label="Nom du logement" :placeholder="defaultNames.unit" />
              <FormsSelect v-model="furnishedLevel" label="Ameublement" placeholder="Non précisé" :options="furnishedSelect" class="[&_select]:w-full [&_select]:rounded-md" />
              <div class="grid grid-cols-3 gap-2.5">
                <FormsInput v-model="surface" label="m²" type="number" mono />
                <FormsInput v-model="bedrooms" label="Chambres" type="number" mono />
                <FormsInput v-model="bathrooms" label="Douches" type="number" mono />
              </div>
              <FormsSelect v-model="waterSource" label="Source d'eau" placeholder="Non précisé" :options="waterSelect" class="[&_select]:w-full [&_select]:rounded-md" />
              <FormsSelect v-model="meterType" label="Compteur" placeholder="Non précisé" :options="meterSelect" class="[&_select]:w-full [&_select]:rounded-md" />
            </div>
            <div v-if="featureOptions.length">
              <p class="mb-2 mt-0 text-[14px] font-bold">Équipements</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="f in featureOptions"
                  :key="f.code"
                  type="button"
                  :aria-pressed="features.includes(f.code)"
                  class="inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 text-[14px] font-semibold"
                  :class="features.includes(f.code) ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'"
                  @click="toggleFeature(f.code)"
                ><Check v-if="features.includes(f.code)" class="h-3.5 w-3.5" :stroke-width="2.2" />{{ f.label }}</button>
              </div>
            </div>
            <div>
              <p class="mb-2 mt-0 text-[14px] font-bold">Le bâtiment dispose de</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="c in PROPERTY_CHARACTERISTICS"
                  :key="c.key"
                  type="button"
                  :aria-pressed="!!characteristics[c.key]"
                  class="inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 text-[14px] font-semibold"
                  :class="characteristics[c.key] ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'"
                  @click="characteristics = { ...characteristics, [c.key]: !characteristics[c.key] }"
                ><Check v-if="characteristics[c.key]" class="h-3.5 w-3.5" :stroke-width="2.2" />{{ c.label }}</button>
              </div>
            </div>
            <label class="block">
              <span class="mb-[7px] block text-[14px] font-bold">Description (facultatif)</span>
              <textarea v-model="unitDescription" placeholder="Ce qui plaît dans ce logement : calme, proche du marché, eau courante…" class="min-h-[84px] w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3.5 text-[16px] outline-none" />
            </label>
            <div class="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-page)] p-4">
              <FormsToggle v-model="onVitrine" label="Afficher sur ma vitrine publique" hint="Votre page propriétaire liste ce bien. La recherche, elle, montre tout bien ayant un logement libre." />
            </div>
            </div>
            <template #footer><CoreButton class="w-full" @click="showUnitDetails = false">Valider</CoreButton></template>
          </CoreModal>
        </div>

        <div v-else-if="step === 2">
          <p class="m-0 mb-3.5 flex items-center gap-1.5 text-[14px] font-semibold" :class="photos.length >= MIN_PHOTOS ? 'text-ok-fg' : 'text-[var(--text-muted)]'">
            <Check v-if="photos.length >= MIN_PHOTOS" class="h-4 w-4" :stroke-width="2.2" /><span class="font-mono">{{ photos.length }} / {{ MIN_PHOTOS }}</span> photos
          </p>
          <label class="block cursor-pointer rounded-lg border-[1.5px] border-dashed border-[var(--border-default)] bg-[var(--surface-page)] p-7 text-center hover:border-green-600">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple class="hidden" :disabled="uploading" @change="addPhotos">
            <span class="mx-auto grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><ImagePlus class="h-5 w-5" :stroke-width="1.9" /></span>
            <p class="mb-0 mt-3 text-[15px] font-bold">
              <template v-if="uploadProgress && uploadProgress.total > 1">Envoi des photos… <span class="font-mono">{{ Math.min(uploadProgress.done + 1, uploadProgress.total) }} / {{ uploadProgress.total }}</span></template>
              <template v-else>{{ uploading ? 'Envoi en cours…' : 'Ajouter des photos' }}</template>
            </p>
            <p class="mb-0 mt-1.5 text-[14px] text-[var(--text-muted)]">JPG, PNG ou WebP · plusieurs à la fois · les photos lourdes sont réduites automatiquement</p>
          </label>
          <p v-if="uploadError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ uploadError }}</p>
          <div v-if="photos.length" class="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div v-for="p in photos" :key="p.id" class="relative h-[110px] overflow-hidden rounded-md bg-sand-200 bg-cover bg-center" :class="confirmPhotoId === p.id ? 'ring-2 ring-danger-fg' : ''" :style="{ backgroundImage: `url(${p.url})` }">
              <CoreBadge v-if="p.is_primary" tone="onPhoto" class="absolute left-1.5 top-1.5">Principale</CoreBadge>
              <div class="absolute inset-x-1.5 bottom-1.5 flex gap-1.5">
                <button v-if="!p.is_primary" type="button" class="h-9 min-w-0 flex-1 truncate rounded-sm bg-white/95 px-2 text-[13px] font-bold text-sand-900 disabled:opacity-50" :disabled="photoBusy" @click="changePhotos({ primaryId: p.id })">Principale</button>
                <div v-else class="flex-1" />
                <button type="button" class="grid h-11 w-11 flex-none place-items-center rounded-sm bg-white/95 text-danger-fg disabled:opacity-50" aria-label="Retirer la photo" :disabled="photoBusy" @click="confirmPhotoId = p.id"><X class="h-4 w-4" :stroke-width="2" /></button>
              </div>
            </div>
          </div>
          <CoreInlineConfirm
            v-if="confirmPhotoId"
            class="mt-3.5"
            tone="danger"
            message="Retirer cette photo ?"
            confirm-label="Retirer"
            :loading="photoBusy"
            @confirm="changePhotos({ removeId: confirmPhotoId! })"
            @cancel="confirmPhotoId = null"
          >
            <p v-if="removalWarning" class="m-0 text-[14px] text-danger-fg-deep">{{ removalWarning }}</p>
          </CoreInlineConfirm>
          <p class="mb-0 mt-3 text-[13px] text-[var(--text-faint)]">{{ UPLOAD_HINT }}. Une annonce avec photos reçoit bien plus de demandes.</p>
        </div>

        <div v-else class="flex flex-col gap-4">
          <div class="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-page)] p-4 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
            <p class="m-0 font-bold text-[var(--text-primary)]">{{ name.trim() || defaultNames.property }}</p>
            <p class="m-0"><span class="font-mono">{{ summary || 'Prix à renseigner' }}</span><template v-if="photos.length"> · {{ photos.length }} photo{{ photos.length > 1 ? 's' : '' }}</template></p>
            <ul class="mb-0 mt-2 list-disc pl-5">
              <li v-if="hasMonthly">Caution : <strong>{{ cautionMonths || 0 }} mois</strong> de loyer, gardée par Ekaaro · avance : <strong>{{ avanceMonths || 0 }} mois</strong><template v-if="Number(fraisDossier) > 0"> · frais de dossier : <span class="font-mono">{{ formatFcfa(Number(fraisDossier)) }}</span></template></li>
              <li v-if="hasNightly">Séjours : <template v-if="Number(bookingRetentionPercentage) > 0"><span class="font-mono">{{ bookingRetentionPercentage }} %</span> retenus par Ekaaro jusqu'au départ</template><template v-else>payés en entier à la réservation</template></li>
            </ul>
          </div>

          <FormsTile :icon="SlidersHorizontal" title="Modifier les conditions" empty-text="Caution, avance, frais de dossier, règles des séjours." :summary="conditionsSummary" @click="showConditionDetails = true" />
          <CoreModal :open="showConditionDetails" title="Conditions" width="640px" @close="showConditionDetails = false">
            <div class="flex flex-col gap-4">
            <div v-if="hasMonthly">
              <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <FormsInput v-model="cautionMonths" label="Caution (mois)" type="number" mono />
                <FormsInput v-model="avanceMonths" label="Avance (mois)" type="number" mono />
                <FormsMoneyInput v-model="fraisDossier" label="Frais de dossier" />
              </div>
              <p class="mb-0 mt-2 text-[14px] text-[var(--text-muted)]">La loi 2022-30 plafonne la caution et l'avance à 3 mois de loyer chacune. La caution est gardée par Ekaaro, jamais versée au propriétaire. Les frais de dossier ne passent pas par Ekaaro : le locataire vous les règle directement.</p>
            </div>
            <div v-if="hasNightly">
              <FormsInput v-model="bookingRetentionPercentage" label="Retenue de garantie sur les séjours (%)" type="number" mono placeholder="0" hint="Gardée par Ekaaro jusqu'au départ du voyageur, puis versée." class="sm:max-w-[320px]" />
              <div class="mt-3.5 rounded-md border border-[var(--border-subtle)] bg-white p-4">
                <FormsToggle v-model="requiresBookingInventory" label="Exiger un état des lieux à l'arrivée" hint="La retenue n'est versée qu'une fois l'état des lieux d'arrivée fait." />
              </div>
            </div>
              <p v-if="showStepError && step4Error" class="m-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ step4Error }}</p>
            </div>
            <template #footer><CoreButton class="w-full" @click="showConditionDetails = false">Valider</CoreButton></template>
          </CoreModal>

          <FormsInput v-model="availableFrom" label="Disponible à partir du (facultatif)" type="date" class="sm:max-w-[260px]" />
          <p class="m-0 text-[14px] leading-[1.6] text-[var(--text-muted)]">{{ canAct ? "Dès la mise en ligne, l'annonce apparaît dans la recherche tant que le logement est libre." : "L'annonce apparaîtra dans la recherche dès que votre identité sera validée, sans rien refaire." }} Vous pourrez tout compléter ou modifier depuis la fiche du bien.</p>
          <p v-if="finalError" class="m-0 rounded-md border border-danger-border bg-danger-bg px-3.5 py-3 text-[14px] font-semibold text-danger-fg">{{ finalError }}</p>
          <div v-if="pricingWarning" class="rounded-md border border-warn-border bg-warn-bg px-3.5 py-3 text-[14px] text-warn-fg">
            <p class="m-0 font-semibold">{{ pricingWarning }}</p>
            <NuxtLink :to="{ path: '/pro/biens/fiche', query: { id: propertyId } }" class="mt-1.5 inline-block font-bold underline">Voir le bien</NuxtLink>
          </div>
        </div>

        <p v-if="currentStepError" class="mb-0 mt-4 text-[14px] font-semibold text-danger-fg">{{ currentStepError }}</p>

        <div class="mt-6 flex justify-between gap-3">
          <CoreButton tone="secondary" :disabled="step === 1" @click="prev">Précédent</CoreButton>
          <CoreButton :disabled="!refsReady || step1Loading || finalLoading || !!pricingWarning" @click="next">{{ nextLabel }}</CoreButton>
        </div>
      </section>
    </div>
  </div>
</template>
