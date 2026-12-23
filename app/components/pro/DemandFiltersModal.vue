<script setup lang="ts">
import type { OpenRequestCriteria } from '~/utils/housingRequest'

/**
 * Filtres des demandes de logement, hors ville et formule (toujours visibles dans la page). Rien
 * n'est appliqué avant « Voir les demandes ».
 */
type Fields = Pick<OpenRequestCriteria, 'neighborhood' | 'unitType' | 'bedrooms' | 'furnished' | 'rent'>
const props = defineProps<{
  value: Fields
  neighborhoods: { id: string; name: string }[]
  unitTypes: { id: string; label: string }[]
  furnished: { code: string; label: string }[]
}>()
const emit = defineEmits<{ close: []; apply: [value: Fields] }>()
const draft = reactive<Fields>({ ...props.value })
function clear() {
  Object.assign(draft, { neighborhood: '', unitType: '', bedrooms: '', furnished: '', rent: '' })
}
const SELECT = 'h-12 w-full rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-3 text-[16px] outline-none focus:border-green-600'
</script>

<template>
  <CoreModal open title="Filtrer les demandes" width="480px" @close="emit('close')">
    <div class="flex flex-col gap-4">
      <label v-if="neighborhoods.length" class="block">
        <span class="mb-[7px] block text-[14px] font-bold">Quartier</span>
        <select v-model="draft.neighborhood" :class="SELECT"><option value="">Tous</option><option v-for="n in neighborhoods" :key="n.id" :value="n.id">{{ n.name }}</option></select>
      </label>
      <label v-if="unitTypes.length" class="block">
        <span class="mb-[7px] block text-[14px] font-bold">Type de logement</span>
        <select v-model="draft.unitType" :class="SELECT"><option value="">Tous</option><option v-for="t in unitTypes" :key="t.id" :value="t.id">{{ t.label }}</option></select>
      </label>
      <p class="mb-0 mt-1 border-t border-sand-200 pt-4 text-[15px] font-bold">Votre logement</p>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-[7px] block text-[14px] font-bold">Chambres</span>
          <select v-model="draft.bedrooms" :class="SELECT"><option value="">Peu importe</option><option v-for="n in 5" :key="n" :value="String(n)">{{ n }}</option></select>
        </label>
        <label v-if="furnished.length" class="block">
          <span class="mb-[7px] block text-[14px] font-bold">Ameublement</span>
          <select v-model="draft.furnished" :class="SELECT"><option value="">Peu importe</option><option v-for="o in furnished" :key="o.code" :value="o.code">{{ o.label }}</option></select>
        </label>
      </div>
      <FormsMoneyInput v-model="draft.rent" label="Prix (au mois ou à la nuit)" />
    </div>
    <template #footer>
      <div class="flex justify-between gap-2.5">
        <CoreButton tone="ghost" @click="clear">Effacer</CoreButton>
        <CoreButton @click="emit('apply', { ...draft })">Voir les demandes</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
