<script setup lang="ts">
import type { UpdateProfilePayload } from '~/types/profile'
import { rowAction, secretPayload, secretValue, type SecretKey } from '~/utils/accountSettings'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Information chiffrée (nom légal, profession, IFU…) : l'API ne la renvoie jamais, on dit seulement
 * si elle est renseignée. La fenêtre part donc vide ; `clearable` permet d'effacer la valeur.
 */
const props = withDefaults(defineProps<{
  field: SecretKey
  label: string
  masked: string | null | undefined
  reason?: string
  placeholder?: string
  mono?: boolean
  clearable?: boolean
  validate?: (value: string) => string | null
}>(), { reason: undefined, placeholder: undefined, mono: false, clearable: false, validate: undefined })
const emit = defineEmits<{ saved: [] }>()

const profileApi = useProfileApi()
const { saved, mark } = useSavedMark()
const editing = ref(false)
const draft = ref('')
const clear = ref(false)
const saving = ref(false)
const error = ref('')
function open() {
  draft.value = ''
  clear.value = false
  error.value = ''
  editing.value = true
}
async function save() {
  const payload = secretPayload(props.field, draft.value, clear.value) as UpdateProfilePayload | null
  if (!payload) return
  error.value = (!clear.value && props.validate?.(draft.value)) || ''
  if (error.value) return
  saving.value = true
  try {
    await profileApi.update(payload)
    editing.value = false
    mark()
    emit('saved')
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AccountSettingRow :label="label" :value="secretValue(masked)" :reason="reason" :action="rowAction(!!masked)" :saved="saved" @action="open" />
  <CoreFormModal v-if="editing" :title="label" :busy="saving" :error="error" :disabled="!clear && !draft.trim()" :dirty="clear || !!draft.trim()" @close="editing = false" @save="save">
    <p v-if="masked" class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">Une valeur est enregistrée. Elle est chiffrée : elle ne se réaffiche pas, mais vous pouvez la remplacer.</p>
    <FormsInput v-model="draft" :label="masked ? 'Nouvelle valeur' : label" :placeholder="clear ? 'Sera effacé' : placeholder" :mono="mono" :disabled="clear" :hint="reason" />
    <button v-if="masked && clearable" type="button" class="mt-1.5 min-h-11 text-[14px] font-bold" :class="clear ? 'text-green-700' : 'text-[var(--text-muted)] underline'" @click="clear = !clear; draft = ''">{{ clear ? 'Ne pas effacer' : 'Effacer la valeur enregistrée' }}</button>
  </CoreFormModal>
</template>
