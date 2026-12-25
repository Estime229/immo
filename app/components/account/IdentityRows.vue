<script setup lang="ts">
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { validateSignup } from '~/utils/onboarding'
import { displayBeninPhone, normalizeBeninPhone } from '~/utils/wallet'

/** Nom affiché, e-mail et téléphone : les trois mêmes lignes dans les trois espaces. Le nom et le téléphone se changent chacun dans une fenêtre. */
defineProps<{ nameReason: string; emailReason: string }>()

const auth = useAuthApi()
const userApi = useUserApi()
const user = useAuthUser()
const name = computed(() => `${user.value?.first_name ?? ''} ${user.value?.last_name ?? ''}`.trim())

const editing = ref(false)
const firstName = ref('')
const lastName = ref('')
const saving = ref(false)
const error = ref('')
const { saved, mark } = useSavedMark()
const dirty = computed(() => firstName.value.trim() !== (user.value?.first_name ?? '') || lastName.value.trim() !== (user.value?.last_name ?? ''))
function open() {
  firstName.value = user.value?.first_name ?? ''
  lastName.value = user.value?.last_name ?? ''
  error.value = ''
  editing.value = true
}
async function save() {
  error.value = validateSignup({ firstName: firstName.value, lastName: lastName.value }) ?? ''
  if (error.value) return
  saving.value = true
  try {
    await userApi.updateIdentity({ first_name: firstName.value.trim(), last_name: lastName.value.trim() })
    await auth.fetchMe()
    editing.value = false
    mark()
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}

/* ---- Téléphone (#107) ---- */
const editingPhone = ref(false)
const phone = ref('')
const { saved: phoneSaved, mark: markPhone } = useSavedMark()
const phoneDirty = computed(() => !!phone.value.trim() && normalizeBeninPhone(phone.value) !== user.value?.phone_number)
function openPhone() {
  phone.value = displayBeninPhone(user.value?.phone_number)
  error.value = ''
  editingPhone.value = true
}
async function savePhone() {
  const normalized = normalizeBeninPhone(phone.value)
  error.value = normalized ? '' : 'Numéro invalide : 8 chiffres, ou 10 chiffres commençant par 01.'
  if (!normalized) return
  saving.value = true
  try {
    await userApi.updatePhone(normalized)
    await auth.fetchMe()
    editingPhone.value = false
    markPhone()
  } catch (e) {
    error.value = e instanceof ApiRequestError && e.status === 409 ? 'Ce numéro est déjà utilisé par un autre compte.' : e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}

const copied = ref(false)
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(user.value?.email ?? '')
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <AccountSettingRow label="Nom affiché" :value="name || 'Non renseigné'" :reason="nameReason" :action="name ? 'Modifier' : 'Ajouter'" :saved="saved" @action="open" />
  <AccountSettingRow label="E-mail" :value="user?.email" :reason="emailReason" :action="copied ? 'Copié' : 'Copier'" @action="copyEmail" />
  <AccountSettingRow label="Téléphone" :value="displayBeninPhone(user?.phone_number) || 'Non renseigné'" reason="Il figure sur vos baux." :action="user?.phone_number ? 'Modifier' : 'Ajouter'" :saved="phoneSaved" @action="openPhone" />

  <CoreFormModal v-if="editing" title="Nom affiché" :busy="saving" :error="error" :disabled="!dirty" :dirty="dirty" @close="editing = false" @save="save">
    <p class="mb-3.5 mt-0 text-[15px] text-[var(--text-secondary)]">{{ nameReason }}</p>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormsInput v-model="firstName" label="Prénom" placeholder="Sèdjro" autocomplete="given-name" />
      <FormsInput v-model="lastName" label="Nom" placeholder="Aholou" autocomplete="family-name" />
    </div>
  </CoreFormModal>

  <CoreFormModal v-if="editingPhone" title="Téléphone" :busy="saving" :error="error" :disabled="!phoneDirty" :dirty="phoneDirty" @close="editingPhone = false" @save="savePhone">
    <FormsInput v-model="phone" label="Votre numéro" type="tel" placeholder="01 97 00 00 00" autocomplete="tel" />
  </CoreFormModal>
</template>
