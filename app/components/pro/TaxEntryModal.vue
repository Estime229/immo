<script setup lang="ts">
import type { TaxEntry, TaxEntryKind, TaxItem } from '~/types/tax'
import { ENTRY_LABELS, parseAmount } from '~/utils/tax'

/** Ajouter ou corriger un montant qu'Ekaaro ne connaît pas : impôt payé, loyer reçu ailleurs, retenue d'un locataire. */
const props = defineProps<{ year: number; entry: TaxEntry | null; kinds: TaxEntryKind[]; items: TaxItem[] }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()

const start = {
  kind: (props.entry?.kind ?? props.kinds[0]!) as string,
  amount: props.entry ? String(Math.round(props.entry.amount)) : '',
  date: props.entry?.occurred_on?.slice(0, 10) ?? '',
  tenant: props.entry?.tenant_label ?? '',
  item: props.entry?.item_setting_id ?? ''
}
const form = reactive({ ...start })
const dirty = computed(() => (Object.keys(start) as (keyof typeof start)[]).some(k => form[k] !== start[k]))
const isRent = computed(() => form.kind === 'rent_income')
/** Seuls les biens comptés : un loyer rattaché à un autre bien n'entrerait pas dans l'estimation. */
const places = computed(() => props.items.filter(i => i.included && i.setting_id).map(i => ({ value: i.setting_id!, label: i.name })))
const title = computed(() => props.entry ? ENTRY_LABELS[props.entry.kind] : props.kinds.length === 2 ? "J'ai payé un impôt" : 'Ajouter un montant')

async function save() {
  const amount = parseAmount(form.amount)
  if (amount === null) {
    error.value = 'Indiquez un montant.'
    return
  }
  const body = {
    kind: form.kind as TaxEntryKind,
    amount,
    occurred_on: form.date || null,
    tenant_label: isRent.value ? form.tenant.trim() || null : null,
    item_setting_id: isRent.value ? form.item || null : props.entry?.item_setting_id ?? null
  }
  const ok = await submit(() => props.entry ? taxApi.updateEntry(props.entry.id, body) : taxApi.createEntry(props.year, body))
  if (ok) emit('saved', props.entry ? 'Montant modifié.' : 'Montant ajouté.')
}
</script>

<template>
  <CoreFormModal :title="title" :save="entry ? 'Enregistrer' : 'Ajouter'" :busy="busy" :error="error" :disabled="!form.amount || !dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <div class="flex flex-col gap-4.5">
      <FormsSelect v-if="!entry" v-model="form.kind" :label="kinds.length === 2 ? 'Lequel' : 'De quoi s\'agit-il'" :options="kinds.map(k => ({ value: k, label: ENTRY_LABELS[k] }))" class="[&_select]:w-full" />
      <FormsMoneyInput v-model="form.amount" label="Montant" placeholder="Ex. 90 000" />
      <template v-if="isRent">
        <FormsInput v-model="form.tenant" label="Locataire (facultatif)" maxlength="150" placeholder="Son nom" />
        <FormsSelect v-if="places.length" v-model="form.item" label="Bien (facultatif)" placeholder="Sans bien précis" :options="places" class="[&_select]:w-full" />
      </template>
      <FormsInput v-model="form.date" label="Date (facultatif)" type="date" />
      <p class="m-0 text-[14px] text-[var(--text-muted)]">Compté dans l'année {{ year }}.</p>
    </div>
  </CoreFormModal>
</template>
