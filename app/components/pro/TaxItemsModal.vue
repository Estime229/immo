<script setup lang="ts">
import type { TaxItem } from '~/types/tax'

/** Choisir les biens comptés dans l'estimation. Rien n'est compté d'office : un bien compté paie aussi la taxe foncière. */
const props = defineProps<{ items: TaxItem[] }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()
const start = props.items.filter(i => i.included).map(i => i.key)
const chosen = ref<string[]>([...start])
const changed = computed(() => props.items.filter(i => chosen.value.includes(i.key) !== start.includes(i.key)))

async function save() {
  // L'un après l'autre : si un envoi échoue, « Enregistrer » les renvoie tous sans créer de doublon.
  const ok = await submit(async () => {
    for (const i of changed.value) await taxApi.updateItem(i, { included: chosen.value.includes(i.key) })
  })
  if (ok) emit('saved', 'Vos biens comptés sont à jour.')
}
</script>

<template>
  <CoreFormModal title="Les biens à compter" :busy="busy" :error="error" :disabled="!changed.length" :dirty="!!changed.length" @close="emit('close')" @save="save">
    <p class="mb-4 mt-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">Cochez ceux que vous déclarez ou voulez déclarer. Un bien déclaré paie la taxe foncière chaque année, même vide.</p>
    <ul class="m-0 flex list-none flex-col gap-2 p-0">
      <li v-for="i in items" :key="i.key">
        <label class="flex min-h-14 cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3" :class="chosen.includes(i.key) ? 'border-green-600 bg-green-50' : 'border-[var(--border-subtle)] bg-white'">
          <input v-model="chosen" type="checkbox" :value="i.key" class="h-5 w-5 flex-none accent-green-700">
          <span class="min-w-0">
            <span class="block text-[15px] font-bold [overflow-wrap:anywhere]">{{ i.name }}</span>
            <span class="mt-0.5 block text-[14px] text-[var(--text-muted)]">{{ [i.city_name, i.collected_rent ? `${formatFcfaShort(i.collected_rent)} de loyers reçus` : 'aucun loyer reçu'].filter(Boolean).join(' · ').replace(/^a/, 'A') }}</span>
          </span>
        </label>
      </li>
    </ul>
  </CoreFormModal>
</template>
