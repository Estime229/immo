<script setup lang="ts">
import type { TeamMember, TeamRegistry } from '~/types/team'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { memberName, memberPayload, sameKeys } from '~/utils/team'

/** Accès d'un membre : son poste, ses permissions et les biens qu'on lui confie. */
const props = defineProps<{ member: TeamMember; registry: TeamRegistry; properties: { id: string; name: string }[] }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const teamApi = useTeamApi()
const preset = ref(props.member.role_preset)
const permissions = ref([...props.member.permissions])
const propertyIds = ref(props.member.properties.map(p => p.id))
/** Choisir un poste coche ses permissions ; en changer une passe l'accès en « Personnalisé ». */
function pickPreset(key: string) {
  preset.value = key
  const perms = props.registry.presets[key]?.permissions
  if (perms) permissions.value = [...perms]
}
watch(permissions, (list) => {
  const perms = props.registry.presets[preset.value]?.permissions
  if (perms && !sameKeys(perms, list)) preset.value = 'custom'
})
const options = computed(() => [...Object.entries(props.registry.presets).map(([value, p]) => ({ value, label: p.label })), { value: 'custom', label: props.member.custom_preset_name || 'Personnalisé' }])
const accessChanged = computed(() => preset.value !== props.member.role_preset || !sameKeys(permissions.value, props.member.permissions))
const propertiesChanged = computed(() => !sameKeys(propertyIds.value, props.member.properties.map(p => p.id)))
const dirty = computed(() => accessChanged.value || propertiesChanged.value)
/**
 * Seulement ce qui change : renvoyer le poste d'un membre invité il y a longtemps lui donnerait, sans
 * le dire, les permissions ajoutées depuis à ce poste (ex. annuler un séjour payé).
 */
const payload = computed(() => memberPayload({ preset: preset.value, permissions: permissions.value, propertyIds: propertyIds.value }, props.registry, { access: accessChanged.value, properties: propertiesChanged.value }))

const busy = ref(false)
const error = ref('')
async function save() {
  if (!permissions.value.length) { error.value = 'Gardez au moins une permission.'; return }
  busy.value = true
  error.value = ''
  try {
    await teamApi.updateMember(props.member.id, payload.value)
    emit('saved')
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "La modification n'a pas pu être enregistrée.") : "La modification n'a pas pu être enregistrée."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal :title="`Accès de ${memberName(member)}`" width="560px" :busy="busy" :error="error" :disabled="!dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <div class="flex flex-col gap-4.5">
      <FormsSelect :model-value="preset" label="Poste" :options="options" class="[&_select]:w-full" @update:model-value="pickPreset" />
      <ProPermissionPicker v-model="permissions" :permissions="registry.permissions" />
      <ProPropertyChecks v-model="propertyIds" :properties="properties" />
    </div>
  </CoreFormModal>
</template>
