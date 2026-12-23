<script setup lang="ts">
import { Check } from '@lucide/vue'
import type { TeamPermission } from '~/types/team'
import { ENFORCED_PERMISSIONS, groupPermissions } from '~/utils/team'

/** Permissions à cocher, par catégorie. Celles que l'API n'applique pas encore portent un astérisque. */
const props = defineProps<{ permissions: TeamPermission[]; disabled?: boolean }>()
const model = defineModel<string[]>({ required: true })
const groups = computed(() => groupPermissions(props.permissions))
function toggle(key: string) {
  model.value = model.value.includes(key) ? model.value.filter(k => k !== key) : [...model.value, key]
}
</script>

<template>
  <div>
    <p class="mb-2 mt-0 text-[14px] font-bold">Permissions</p>
    <div v-for="g in groups" :key="g.category" class="mb-3">
      <p class="mb-1.5 mt-0 text-[14px] text-[var(--text-muted)]">{{ g.category }}</p>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="p in g.items"
          :key="p.key"
          type="button"
          class="inline-flex min-h-10 items-center gap-1.5 rounded-pill border px-3 text-[14px] font-semibold disabled:cursor-not-allowed"
          :class="model.includes(p.key) ? 'border-green-600 bg-green-50 text-green-800' : 'border-[var(--border-default)] bg-white text-[var(--text-muted)]'"
          :disabled="disabled"
          :title="ENFORCED_PERMISSIONS[p.key] ? `Permet de ${ENFORCED_PERMISSIONS[p.key]}` : 'Sans effet pour l\'instant'"
          :aria-pressed="model.includes(p.key)"
          @click="toggle(p.key)"
        ><Check v-if="model.includes(p.key)" class="h-3.5 w-3.5" :stroke-width="2.2" />{{ p.label }}{{ ENFORCED_PERMISSIONS[p.key] ? '' : ' *' }}</button>
      </div>
    </div>
    <p class="m-0 text-[13px] leading-[1.5] text-[var(--text-faint)]">* Sans effet pour l'instant : seules les permissions sans astérisque changent ce que le membre peut faire.</p>
  </div>
</template>
