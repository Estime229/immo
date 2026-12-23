<script setup lang="ts">
import type { RolePreset, TeamRegistry } from '~/types/team'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { sameKeys } from '~/utils/team'

/** Poste réutilisable à l'invitation (« Gardien », « Assistante »…) : un nom et des permissions. */
const props = defineProps<{ preset: RolePreset | null; registry: TeamRegistry }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const teamApi = useTeamApi()
const name = ref(props.preset?.name ?? '')
const permissions = ref([...(props.preset?.permissions ?? [])])
const dirty = computed(() => name.value.trim() !== (props.preset?.name ?? '') || !sameKeys(permissions.value, props.preset?.permissions ?? []))
const busy = ref(false)
const error = ref('')
async function save() {
  if (!name.value.trim()) { error.value = 'Donnez un nom au poste.'; return }
  if (!permissions.value.length) { error.value = 'Cochez au moins une permission.'; return }
  busy.value = true
  error.value = ''
  const payload = { name: name.value.trim(), permissions: permissions.value }
  try {
    if (props.preset) await teamApi.updatePreset(props.preset.id, payload)
    else await teamApi.createPreset(payload)
    emit('saved')
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le poste n'a pas pu être enregistré.") : "Le poste n'a pas pu être enregistré."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal :title="preset ? 'Modifier le poste' : 'Nouveau poste'" width="560px" :busy="busy" :error="error" :disabled="!dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <p v-if="preset" class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">Les membres déjà invités gardent leurs permissions actuelles.</p>
    <FormsInput v-model="name" label="Nom du poste" placeholder="Ex. Gardien" class="mb-4.5" />
    <ProPermissionPicker v-model="permissions" :permissions="registry.permissions" />
  </CoreFormModal>
</template>
