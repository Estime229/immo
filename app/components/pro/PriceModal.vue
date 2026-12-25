<script setup lang="ts">
import type { BillingFrequency, UnitPricing } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { freqLabel, freqUnit, validatePrice } from '~/utils/stayPricing'

/** Ajouter un tarif (`frequencies` : ceux qui manquent) ou modifier `tier`. */
const props = defineProps<{ unitId: string; tier: UnitPricing | null; frequencies: BillingFrequency[] }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const pricingApi = useUnitPricingApi()
const frequency = ref<string>(props.tier?.billing_frequency ?? props.frequencies[0] ?? 'daily')
const start = { price: props.tier ? String(Math.round(Number(props.tier.price))) : '', min: String(props.tier?.min_periods ?? 1) }
const price = ref(start.price)
const min = ref(start.min)
const dirty = computed(() => price.value !== start.price || String(min.value) !== start.min)

const busy = ref(false)
const error = ref('')
async function save() {
  const n = Number(min.value)
  error.value = validatePrice(price.value) ?? (n >= 1 && Number.isInteger(n) ? '' : 'Le minimum doit être un nombre entier, au moins 1.')
  if (error.value) return
  busy.value = true
  const values = { price: Number(price.value.replace(/\s/g, '')), min_periods: n }
  const name = freqLabel(frequency.value).toLowerCase()
  try {
    if (props.tier) await pricingApi.updatePricing(props.unitId, props.tier.id, values)
    else await pricingApi.createPricing(props.unitId, { billing_frequency: frequency.value as BillingFrequency, ...values })
    emit('saved', props.tier ? `Tarif «\u00a0${name}\u00a0» mis à jour.` : `Tarif «\u00a0${name}\u00a0» ajouté.`)
  } catch (e) {
    const fallback = props.tier ? "L'enregistrement a échoué." : "L'ajout a échoué."
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal :title="tier ? `Tarif ${freqLabel(frequency).toLowerCase()}` : 'Ajouter un tarif'" :save="tier ? 'Enregistrer' : 'Ajouter'" :busy="busy" :error="error" :disabled="!price || (!!tier && !dirty)" :dirty="dirty" @close="emit('close')" @save="save">
    <div class="flex flex-col gap-4">
      <FormsSelect v-if="!tier" v-model="frequency" label="Type de tarif" :options="frequencies.map(f => ({ value: f, label: freqLabel(f) }))" class="[&_select]:w-full" />
      <FormsMoneyInput v-model="price" :label="`Prix pour ${frequency === 'daily' || frequency === 'weekly' ? 'une' : 'un'} ${freqUnit(frequency)[0]}`" placeholder="Ex. 15 000" />
      <FormsInput v-model="min" :label="`Minimum (${freqUnit(frequency)[1]})`" type="number" min="1" mono hint="Le tarif s'applique à partir de cette durée." />
    </div>
  </CoreFormModal>
</template>
