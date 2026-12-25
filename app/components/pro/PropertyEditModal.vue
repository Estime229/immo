<script setup lang="ts">
import { Check } from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { formatCoords, preciseLocation, toCoordinate, type GeoPoint } from '~/utils/geo'
import { PROPERTY_CHARACTERISTICS } from '~/utils/propertyForm'
import { PROPERTY_STATUS_LABEL } from '~/utils/proProperties'

/**
 * « Modifier le bien », ouverte depuis la fiche. `focusMap` : arrive directement sur la carte
 * (bouton « Placer sur la carte »). La suppression n'est pas ici : elle est dans le menu de la fiche.
 */
const props = withDefaults(defineProps<{ property: PropertySearchResult; focusMap?: boolean }>(), { focusMap: false })
const emit = defineEmits<{ close: []; saved: [] }>()

const propertiesApi = useLandlordPropertiesApi()
const refData = useReferenceData()

/*
 * Position : `preciseLocation` écarte les points hors du Bénin (cas réel d'un
 * bien placé en pleine mer). Une position enregistrée ne peut être que
 * déplacée — l'API renvoie 500 si on envoie `null` (vérifié le 2026-09-28).
 */
const savedGps = preciseLocation(props.property.gps_latitude, props.property.gps_longitude)
const hasStoredGps = toCoordinate(props.property.gps_latitude) !== null && toCoordinate(props.property.gps_longitude) !== null
const storedGpsInvalid = hasStoredGps && !savedGps

const chars = props.property.characteristics ?? {}
const edit = ref({
  name: props.property.name,
  status: props.property.status as string,
  description: props.property.description?.fr ?? '',
  buildingType: props.property.building_type as string,
  cityId: props.property.city_id ?? '',
  neighborhoodId: props.property.neighborhood_id ?? '',
  address: props.property.address ?? '',
  gps: savedGps as GeoPoint | null,
  onVitrine: props.property.is_publicly_listed,
  characteristics: Object.fromEntries(PROPERTY_CHARACTERISTICS.map(c => [c.key, chars[c.key] === true])) as Record<string, boolean>
})
const baseline = JSON.stringify(edit.value)
const dirty = computed(() => JSON.stringify(edit.value) !== baseline)

const propertyTypes = ref<{ value: string; label: string }[]>([])
const cities = ref<{ id: string; name: string }[]>([])
const neighborhoods = ref<{ id: string; name: string }[]>([])
const cityOptions = computed(() => cities.value.map(c => ({ value: c.id, label: c.name })))
const neighborhoodOptions = computed(() => neighborhoods.value.map(n => ({ value: n.id, label: n.name })))
const PROPERTY_STATUS_OPTIONS = Object.entries(PROPERTY_STATUS_LABEL).map(([value, label]) => ({ value, label }))
const editCityName = computed(() => cities.value.find(c => c.id === edit.value.cityId)?.name ?? props.property.city?.name ?? null)
const gpsSection = ref<HTMLElement | null>(null)

onMounted(async () => {
  const [pt, c, n] = await Promise.all([
    refData.fetchRef('PROPERTY_TYPE'),
    refData.fetchCities(),
    edit.value.cityId ? refData.fetchNeighborhoods(edit.value.cityId) : Promise.resolve([])
  ])
  propertyTypes.value = pt.map(e => ({ value: e.code, label: e.labels.fr ?? e.code }))
  cities.value = c
  neighborhoods.value = n
  if (!props.focusMap) return
  await nextTick()
  gpsSection.value?.scrollIntoView({ block: 'start' })
})
async function onCityChange(id: string) {
  edit.value.cityId = id
  edit.value.neighborhoodId = ''
  neighborhoods.value = id ? await refData.fetchNeighborhoods(id) : []
}

const saving = ref(false)
const saveError = ref('')
async function save() {
  if (!edit.value.name.trim() || saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    await propertiesApi.update(props.property.id, {
      name: edit.value.name.trim(),
      status: edit.value.status,
      description: edit.value.description.trim() ? { fr: edit.value.description.trim() } : undefined,
      building_type: edit.value.buildingType,
      city_id: edit.value.cityId || undefined,
      neighborhood_id: edit.value.neighborhoodId || null,
      address: edit.value.address.trim(),
      ...(edit.value.gps ? { gps_latitude: edit.value.gps.lat, gps_longitude: edit.value.gps.lng } : {}),
      characteristics: edit.value.characteristics,
      is_publicly_listed: edit.value.onVitrine
    })
    emit('saved')
  } catch (e) {
    saveError.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <CoreModal open title="Modifier le bien" width="720px" :dirty="dirty || saving" @close="emit('close')">
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <FormsInput v-model="edit.name" label="Nom du bien" :invalid="!edit.name.trim()" :hint="!edit.name.trim() ? 'Le nom est obligatoire.' : undefined" />
      <FormsSelect v-model="edit.buildingType" label="Type de bâtiment" :options="propertyTypes" class="[&_select]:w-full" />
      <FormsSelect :model-value="edit.cityId" label="Ville" :options="cityOptions" class="[&_select]:w-full" @update:model-value="onCityChange" />
      <FormsSelect v-model="edit.neighborhoodId" label="Quartier" placeholder="Non précisé" :options="neighborhoodOptions" class="[&_select]:w-full" />
      <FormsInput v-model="edit.address" label="Adresse" placeholder="Rue 12.45, Fidjrossè" />
      <FormsSelect v-model="edit.status" label="État du bâtiment" :options="PROPERTY_STATUS_OPTIONS" class="[&_select]:w-full" />
    </div>
    <p class="mb-0 mt-1.5 text-[13px] text-[var(--text-faint)]">L'état du bâtiment est informatif : la présence dans la recherche dépend uniquement des logements libres.</p>
    <div ref="gpsSection" class="mt-4">
      <p class="mb-1 mt-0 text-[14px] font-bold">Position sur la carte</p>
      <p v-if="storedGpsInvalid" class="mb-2.5 mt-0 text-[14px] font-semibold text-warn-fg">La position enregistrée (<span class="font-mono">{{ formatCoords({ lat: Number(property.gps_latitude), lng: Number(property.gps_longitude) }) }}</span>) est hors du Bénin : replacez le bâtiment.</p>
      <p v-else class="mb-2.5 mt-0 text-[14px] text-[var(--text-muted)]">Les locataires voient le bien à cet endroit, dans la recherche et sur l'annonce.</p>
      <MapPicker v-model="edit.gps" :city-name="editCityName" :clearable="!hasStoredGps" />
    </div>
    <label class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Description</span>
      <textarea v-model="edit.description" class="min-h-[80px] w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3.5 text-[16px] outline-none" />
    </label>
    <p class="mb-2 mt-4 text-[14px] font-bold">Le bâtiment dispose de</p>
    <div class="flex flex-wrap gap-2">
      <button
        v-for="c in PROPERTY_CHARACTERISTICS"
        :key="c.key"
        type="button"
        :aria-pressed="!!edit.characteristics[c.key]"
        class="inline-flex items-center gap-1.5 rounded-pill border px-3.5 py-2 text-[14px] font-semibold"
        :class="edit.characteristics[c.key] ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)]'"
        @click="edit.characteristics = { ...edit.characteristics, [c.key]: !edit.characteristics[c.key] }"
      ><Check v-if="edit.characteristics[c.key]" class="h-3.5 w-3.5" :stroke-width="2.2" />{{ c.label }}</button>
    </div>
    <div class="mt-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-page)] p-4">
      <FormsToggle v-model="edit.onVitrine" label="Afficher ce bien sur ma vitrine" hint="Votre page propriétaire publique le liste. La recherche, elle, montre tout bien ayant un logement libre." />
    </div>

    <template #footer>
      <p v-if="saveError" class="mb-3 mt-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ saveError }}</p>
      <div class="flex gap-2.5 sm:justify-end">
        <CoreButton tone="secondary" class="flex-1 sm:flex-none" @click="emit('close')">Annuler</CoreButton>
        <CoreButton class="flex-1 sm:flex-none" :disabled="!edit.name.trim() || !dirty || saving" @click="save">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
