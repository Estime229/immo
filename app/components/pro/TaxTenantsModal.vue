<script setup lang="ts">
import type { TaxTenant } from '~/types/tax'

/** Une entreprise locataire retient l'impôt sur le loyer et le verse elle-même : il est alors déduit de l'estimation. */
const props = defineProps<{ tenants: TaxTenant[] }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()
/** Un locataire peut avoir plusieurs baux : une seule question par personne. */
const people = props.tenants.filter((t, i, all) => t.tenant_id && all.findIndex(x => x.tenant_id === t.tenant_id) === i)
const start = Object.fromEntries(people.map(t => [t.tenant_id!, t.withholds === null ? '' : t.withholds ? 'yes' : 'no']))
const answers = reactive({ ...start })
const changed = computed(() => people.filter(t => answers[t.tenant_id!] !== start[t.tenant_id!]))

async function save() {
  const ok = await submit(async () => {
    for (const t of changed.value) await taxApi.setTenantWithholding(t.tenant_id!, answers[t.tenant_id!] === 'yes')
  })
  if (ok) emit('saved', "C'est noté, l'estimation est à jour.")
}
</script>

<template>
  <CoreFormModal title="Qui retient l'impôt sur le loyer ?" :busy="busy" :error="error" :disabled="!changed.length" :dirty="!!changed.length" @close="emit('close')" @save="save">
    <p class="mb-2 mt-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">Une entreprise locataire garde souvent une part du loyer et la verse elle-même aux impôts. Un particulier ne le fait pas.</p>
    <ul class="m-0 list-none p-0">
      <li v-for="t in people" :key="t.tenant_id!" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-sand-200 py-3 last:border-b-0">
        <span class="min-w-0">
          <span class="block text-[15px] font-bold [overflow-wrap:anywhere]">{{ t.name }}</span>
          <span v-if="t.unit_name" class="block text-[14px] text-[var(--text-muted)]">{{ t.unit_name }}</span>
        </span>
        <FormsSegmentedControl v-model="answers[t.tenant_id!]!" size="sm" role="group" :aria-label="`${t.name} retient l'impôt`" :options="[{ value: 'no', label: 'Non' }, { value: 'yes', label: 'Oui' }]" />
      </li>
    </ul>
  </CoreFormModal>
</template>
