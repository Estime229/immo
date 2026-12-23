<script setup lang="ts">
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { addDays } from '~/utils/stayPricing'

/** Rendre un logement indisponible quelques jours. L'API attend le lendemain du dernier jour comme fin. */
export interface CreatedBlock { id: string; start_date: string; end_date: string; note: string | null }
const props = defineProps<{ unitId: string; today: string }>()
const emit = defineEmits<{ close: []; saved: [block: CreatedBlock] }>()

const pricingApi = useUnitPricingApi()
const first = ref('')
const last = ref('')
const note = ref('')
const busy = ref(false)
const error = ref('')
async function save() {
  error.value = first.value < props.today
    ? 'On ne peut pas bloquer des jours déjà passés.'
    : last.value < first.value ? 'Le dernier jour doit être après le premier.' : ''
  if (error.value) return
  busy.value = true
  const block = { start_date: first.value, end_date: addDays(last.value, 1), note: note.value.trim() || null }
  try {
    const created = await pricingApi.blockAvailability(props.unitId, { ...block, note: block.note ?? undefined })
    emit('saved', { id: created.id, ...block })
  } catch (e) {
    error.value = e instanceof ApiRequestError && e.status === 409
      ? 'Ces dates chevauchent déjà un bail, un séjour ou un autre blocage.'
      : e instanceof ApiRequestError ? errorText(e.mapped, 'Le blocage a échoué.') : 'Le blocage a échoué.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Bloquer des dates" save="Bloquer" saving="Blocage…" :busy="busy" :error="error" :disabled="!first || !last" :dirty="!!(first || last || note)" @close="emit('close')" @save="save">
    <p class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">Personne ne pourra réserver ces jours-là.</p>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 [&_input]:min-w-0 [&_input]:max-w-full [&_input]:appearance-none">
      <FormsInput v-model="first" label="Premier jour bloqué" type="date" :min="today" />
      <FormsInput v-model="last" label="Dernier jour bloqué" type="date" :min="first || today" />
    </div>
    <FormsInput v-model="note" label="Motif (facultatif)" placeholder="Travaux, usage personnel…" hint="Visible par vous seul, sur cet appareil." class="mt-3.5" />
  </CoreFormModal>
</template>
