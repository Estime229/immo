<script setup lang="ts">
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Métier, années d'expérience et présentation : ce qui décide des demandes reçues et de la visibilité auprès des propriétaires. */
const emit = defineEmits<{ close: []; saved: [hadTrade: boolean] }>()

const artisan = useArtisanProfile()
const profileApi = useArtisanProfileApi()
const p = artisan.profile.value
const start = { trade: p?.trade_reference_id ?? '', bio: p?.bio ?? '', years: p?.years_experience != null ? String(p.years_experience) : '' }
const trade = ref(start.trade)
const bio = ref(start.bio)
const years = ref(start.years)
onMounted(() => artisan.ensureTrades())

const dirty = computed(() => trade.value !== start.trade || bio.value !== start.bio || years.value !== start.years)
const yearsError = computed(() => {
  const v = String(years.value).trim()
  if (!v) return ''
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 60 ? '' : "Indiquez un nombre d'années entre 0 et 60."
})

const saving = ref(false)
const error = ref('')
async function save() {
  saving.value = true
  error.value = ''
  try {
    artisan.setProfile(await profileApi.update({
      trade_reference_id: trade.value,
      // Chaîne vide envoyée telle quelle : sans cela, une présentation effacée restait enregistrée.
      bio: bio.value.trim(),
      years_experience: String(years.value).trim() ? Number(years.value) : undefined
    }))
    emit('saved', !!start.trade)
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Mon activité" width="560px" :busy="saving" :error="error" :disabled="!trade || !!yearsError || !dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <fieldset class="m-0 border-0 p-0">
      <legend class="mb-[7px] p-0 text-[14px] font-bold">Métier</legend>
      <div v-if="artisan.tradesState.value === 'idle' || artisan.tradesState.value === 'loading'" class="flex flex-wrap gap-2">
        <span v-for="i in 4" :key="i" class="h-[38px] w-[96px] animate-pulse rounded-pill bg-sand-200" />
      </div>
      <p v-else-if="artisan.tradesState.value === 'error'" class="m-0 text-[14px] font-semibold text-danger-fg">
        La liste des métiers n'a pas pu être chargée.
        <button type="button" class="ml-1 font-bold underline" @click="artisan.loadTrades">Réessayer</button>
      </p>
      <div v-else class="flex flex-wrap gap-2">
        <button
          v-for="t in artisan.trades.value"
          :key="t.id"
          type="button"
          class="min-h-11 rounded-pill border px-3.5 text-[14px] font-bold transition-colors"
          :class="trade === t.id ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-secondary)] hover:bg-sand-50'"
          :aria-pressed="trade === t.id"
          @click="trade = t.id"
        >{{ t.labels.fr }}</button>
      </div>
      <p class="mb-0 mt-[7px] text-[14px] text-[var(--text-faint)]">Il décide des demandes que vous recevez.</p>
    </fieldset>
    <FormsInput v-model="years" class="mt-4.5 max-w-[220px]" type="number" label="Années d'expérience" :invalid="!!yearsError" :hint="yearsError || 'Facultatif.'" mono />
    <label class="mt-4.5 block">
      <span class="mb-[7px] block text-[14px] font-bold">Présentation</span>
      <textarea v-model="bio" maxlength="1000" placeholder="Plombier depuis 8 ans, spécialisé fuites et sanitaires." class="min-h-[110px] w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3.5 text-[16px] outline-none focus:border-green-600" />
      <span class="mt-[7px] block text-[14px] text-[var(--text-faint)]">Sans présentation, les propriétaires ne vous voient pas dans la liste des artisans.</span>
    </label>
  </CoreFormModal>
</template>
