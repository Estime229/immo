<script setup lang="ts">
import type { HousingRequestCriteria } from '~/types/tenant'
import { requestCriteria } from '~/utils/housingRequest'

/** Ce que cherche le locataire ; les libellés du type et de l'ameublement viennent des référentiels (facultatifs). */
const props = defineProps<{ request: HousingRequestCriteria }>()
const refData = useReferenceData()
const labels = ref<{ unitType?: string; furnished?: string }>({})
onMounted(async () => {
  try {
    const [types, furnished] = await Promise.all([refData.fetchRef('UNIT_TYPE'), refData.fetchRef('FURNISHED_LEVEL')])
    labels.value = {
      unitType: types.find(e => e.id === props.request.unit_type_reference_id)?.labels.fr,
      furnished: furnished.find(e => e.code === props.request.desired_furnished_level)?.labels.fr
    }
  } catch {
    // Sans référentiel, ces deux critères ne sont pas affichés.
  }
})
const items = computed(() => requestCriteria(props.request, labels.value))
</script>

<template>
  <DataFacts :items="items" />
</template>
