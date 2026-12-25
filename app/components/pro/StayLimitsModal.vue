<script setup lang="ts">
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { parseStayLimits } from '~/utils/stayPricing'

/** Durée minimum et maximum d'un séjour, appliquée par l'API à chaque réservation. */
const props = defineProps<{ propertyId: string; unitId: string; min?: number | null; max?: number | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const propertiesApi = useLandlordPropertiesApi()
const start = { min: props.min ? String(props.min) : '', max: props.max ? String(props.max) : '' }
const min = ref(start.min)
const max = ref(start.max)
const dirty = computed(() => min.value !== start.min || max.value !== start.max)
const busy = ref(false)
const error = ref('')
async function save() {
  const limits = parseStayLimits(min.value, max.value)
  if ('error' in limits) { error.value = limits.error; return }
  busy.value = true
  error.value = ''
  try {
    await propertiesApi.updateUnit(props.propertyId, props.unitId, { min_duration_days: limits.min, max_duration_days: limits.max })
    emit('saved')
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Durée de séjour" :busy="busy" :error="error" :disabled="!dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <p class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">Le locataire doit la respecter en réservant. Laissez vide pour ne rien imposer.</p>
    <div class="grid grid-cols-2 gap-3 [&_input]:min-w-0">
      <FormsInput v-model="min" label="Minimum (nuits)" type="number" min="1" mono placeholder="1" />
      <FormsInput v-model="max" label="Maximum (nuits)" type="number" min="1" mono placeholder="Aucun" />
    </div>
  </CoreFormModal>
</template>
