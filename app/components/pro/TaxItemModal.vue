<script setup lang="ts">
import type { TaxEntry, TaxItem, TaxItemPatch, TaxLandType } from '~/types/tax'
import { parseAmount, parseRate, percent } from '~/utils/tax'

/** Ce qui sert à calculer la taxe foncière d'un bien. Le montant de l'avis reçu remplace l'estimation. */
const props = defineProps<{ item: TaxItem; year: number; entries: TaxEntry[] }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()

const start = {
  land: props.item.land_type as string,
  value: props.item.rental_value === null ? '' : String(Math.round(props.item.rental_value)),
  rate: props.item.tfu_rate_override === null ? '' : String(props.item.tfu_rate_override).replace('.', ','),
  notice: props.item.tfu.notice_amount === null ? '' : String(Math.round(props.item.tfu.notice_amount))
}
const form = reactive({ ...start })
const dirty = computed(() => (Object.keys(start) as (keyof typeof start)[]).some(k => form[k] !== start[k]))
const built = computed(() => form.land === 'built')
const rateHint = computed(() => props.item.tfu_rate_override === null && props.item.tfu.rate !== null && form.land === start.land
  ? `Laissez vide pour garder le taux habituel (${percent(props.item.tfu.rate)}).`
  : 'Laissez vide pour prendre le taux habituel.')

async function save() {
  const rate = parseRate(form.rate)
  if (rate === undefined) {
    error.value = 'Le taux doit être un nombre entre 0 et 100, par exemple 6 ou 4,5.'
    return
  }
  const patch: TaxItemPatch = {}
  if (form.land !== start.land) patch.land_type = form.land as TaxLandType
  if (form.value !== start.value) patch.rental_value = parseAmount(form.value)
  if (form.rate !== start.rate) patch.tfu_rate_override = rate

  const ok = await submit(async () => {
    const setting = await taxApi.updateItem(props.item, patch)
    if (form.notice === start.notice) return
    const amount = parseAmount(form.notice)
    const known = props.entries.filter(e => e.kind === 'tfu_notice' && e.item_setting_id === setting.id)
    // L'API retient le dernier avis saisi : on corrige celui-là, et effacer le montant les retire tous.
    if (amount === null) for (const e of known) await taxApi.deleteEntry(e.id)
    else if (known.length) await taxApi.updateEntry(known.at(-1)!.id, { amount })
    else await taxApi.createEntry(props.year, { kind: 'tfu_notice', amount, item_setting_id: setting.id })
  })
  if (ok) emit('saved', `«\u00a0${props.item.name}\u00a0» est à jour.`)
}
</script>

<template>
  <CoreFormModal :title="item.name" :busy="busy" :error="error" :disabled="!dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <div class="flex flex-col gap-4.5">
      <div>
        <span class="mb-[7px] block text-[14px] font-bold">C'est</span>
        <FormsSegmentedControl v-model="form.land" size="sm" :options="[{ value: 'built', label: 'Un bien construit' }, { value: 'unbuilt', label: 'Un terrain nu' }]" />
      </div>
      <FormsMoneyInput v-model="form.notice" :label="`Montant de l'avis de taxe foncière ${year}`" placeholder="Ex. 108 000" hint="Si vous l'avez reçu, il remplace l'estimation." />
      <FormsMoneyInput v-model="form.value" :label="built ? 'Valeur locative par an' : 'Valeur du terrain'" placeholder="Ex. 1 800 000" :hint="built ? 'Souvent écrite sur l\'avis. Sans elle, l\'estimation part des loyers reçus.' : 'Souvent écrite sur l\'avis.'" />
      <FormsInput v-model="form.rate" label="Taux de votre commune (%)" inputmode="decimal" mono placeholder="Ex. 6" :hint="rateHint" />
    </div>
  </CoreFormModal>
</template>
