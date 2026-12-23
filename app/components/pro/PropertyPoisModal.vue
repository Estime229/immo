<script setup lang="ts">
import { MapPin, Plus, X } from '@lucide/vue'
import type { PointOfInterest } from '~/types/landlordProperty'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { NOISE_LEVELS, POI_TYPES, poiTypeLabel } from '~/utils/propertyForm'

/** Alentours d'un bien (points d'intérêt) : ajouter ou retirer un repère, enregistré aussitôt. */
const props = defineProps<{ propertyId: string; pois: PointOfInterest[] }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const propertiesApi = useLandlordPropertiesApi()
function formatError(e: unknown, fallback: string) {
  return e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
}
const poiForm = ref({ type: 'mosque', name: '', distance: '', noise: '' })
const poiError = ref('')
const poiSaving = ref(false)
const POI_OPTIONS = POI_TYPES.map(p => ({ value: p.code, label: p.label }))
const NOISE_OPTIONS = NOISE_LEVELS.map(n => ({ value: n.code, label: n.label }))
const poiLabel = poiTypeLabel
function noiseLabel(code: string | null) {
  return NOISE_LEVELS.find(n => n.code === code)?.label ?? ''
}
async function addPoi() {
  poiError.value = ''
  const distance = poiForm.value.distance.trim()
  if (distance && !(Number(distance) >= 0)) {
    poiError.value = 'La distance doit être un nombre de mètres.'
    return
  }
  poiSaving.value = true
  try {
    await propertiesApi.addPoi(props.propertyId, {
      poi_type: poiForm.value.type,
      name: poiForm.value.name.trim() || undefined,
      distance_meters: distance ? Number(distance) : undefined,
      noise_level: poiForm.value.noise || undefined
    })
    poiForm.value = { type: poiForm.value.type, name: '', distance: '', noise: '' }
    emit('changed')
  } catch (e) {
    poiError.value = formatError(e, "L'ajout a échoué.")
  } finally {
    poiSaving.value = false
  }
}
async function removePoi(id: string) {
  poiError.value = ''
  try {
    await propertiesApi.removePoi(props.propertyId, id)
    emit('changed')
  } catch (e) {
    poiError.value = formatError(e, 'La suppression a échoué.')
  }
}
const dirty = computed(() => !!poiForm.value.name.trim() || !!poiForm.value.distance.trim())
</script>

<template>
  <CoreModal open title="Alentours" width="620px" :dirty="dirty" @close="emit('close')">
    <p class="mb-4 mt-0 text-[15px] text-[var(--text-muted)]">Signalez ce qui se trouve autour : mosquée, église, bar, marché, école… Les locataires y sont très attentifs (bruit, horaires).</p>
    <div class="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
      <FormsSelect v-model="poiForm.type" label="Type" :options="POI_OPTIONS" class="[&_select]:w-full" />
      <FormsInput v-model="poiForm.name" label="Nom (facultatif)" placeholder="Marché Dantokpa" />
      <FormsInput v-model="poiForm.distance" label="Distance (m)" type="number" mono placeholder="200" />
      <FormsSelect v-model="poiForm.noise" label="Bruit" placeholder="Non précisé" :options="NOISE_OPTIONS" class="[&_select]:w-full" />
      <CoreButton tone="secondary" class="inline-flex items-center justify-center gap-1.5 sm:col-span-2" :disabled="poiSaving" @click="addPoi"><Plus class="h-4 w-4" :stroke-width="1.9" />{{ poiSaving ? '…' : 'Ajouter' }}</CoreButton>
    </div>
    <p v-if="poiError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ poiError }}</p>
    <p v-if="!pois.length" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">Rien de signalé pour l'instant : ajoutez le premier repère ci-dessus.</p>
    <div v-else class="mt-3">
      <div v-for="p in pois" :key="p.id" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0">
        <div class="grid h-9 w-9 flex-none place-items-center rounded-md bg-sand-200 text-[var(--text-secondary)]"><MapPin class="h-4 w-4" :stroke-width="1.9" /></div>
        <div class="min-w-0 flex-1">
          <p class="m-0 text-[15px] font-bold">{{ poiLabel(p.poi_type) }}<template v-if="p.name"> · {{ p.name }}</template></p>
          <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ [p.distance_meters != null ? `${p.distance_meters} m` : '', noiseLabel(p.noise_level)].filter(Boolean).join(' · ') || 'Distance non précisée' }}</p>
        </div>
        <button type="button" class="inline-flex items-center gap-1 rounded-pill px-3 py-2 text-[13px] font-bold text-danger-fg hover:bg-danger-bg" @click="removePoi(p.id)"><X class="h-3.5 w-3.5" :stroke-width="1.9" />Retirer</button>
      </div>
    </div>

    <template #footer>
      <CoreButton full-width tone="secondary" @click="emit('close')">Terminé</CoreButton>
    </template>
  </CoreModal>
</template>
