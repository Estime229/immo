<script setup lang="ts">
import { Check, Copy } from '@lucide/vue'
import { rowAction } from '~/utils/accountSettings'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Connexion, mot de passe et suppression du compte, communs aux espaces. `check` : ce qui empêche déjà
 * la suppression, quand l'espace le sait (sinon l'API répond, et son motif s'affiche).
 */
const props = withDefaults(defineProps<{
  deleteReason: string
  check?: { state: 'loading' | 'error' | 'ready'; blockers: string[] }
}>(), { check: () => ({ state: 'ready', blockers: [] }) })
defineEmits<{ retryCheck: [] }>()

const user = useAuthUser()
const authApi = useAuthApi()
const userApi = useUserApi()

/* ---- Mot de passe (facultatif : le code par e-mail suffit pour entrer) ---- */
const passwordOpen = ref(false)
const current = ref('')
const next = ref('')
const again = ref('')
const saving = ref(false)
const error = ref('')
const { saved, mark } = useSavedMark()
function openPassword() {
  current.value = ''
  next.value = ''
  again.value = ''
  error.value = ''
  passwordOpen.value = true
}
/** Codes de secours : montrés une seule fois, dans une fenêtre qui ne se ferme pas sur un clic à côté. */
const codes = ref<string[] | null>(null)
const copied = ref(false)
async function savePassword() {
  if (next.value.length < 8) { error.value = 'Le mot de passe doit contenir au moins 8 caractères.'; return }
  if (next.value !== again.value) { error.value = 'Les mots de passe ne correspondent pas.'; return }
  saving.value = true
  error.value = ''
  try {
    const result = await authApi.setPassword({ new_password: next.value, current_password: user.value?.has_password ? current.value : undefined })
    if (user.value) user.value.has_password = true
    passwordOpen.value = false
    copied.value = false
    codes.value = result.recovery_codes?.length ? result.recovery_codes : null
    mark()
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}
async function copyCodes() {
  try {
    await navigator.clipboard.writeText((codes.value ?? []).join('\n'))
    copied.value = true
  } catch {
    copied.value = false
  }
}

/* ---- Suppression du compte ---- */
const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')
const canDelete = computed(() => props.check.state === 'ready' && !props.check.blockers.length)
async function confirmDelete() {
  deleting.value = true
  deleteError.value = ''
  try {
    const result = await userApi.deleteAccount()
    // Refus de l'API (bail actif, solde non nul…) : réponse 200 avec un motif, sans déconnexion.
    if (result.status !== 'completed') {
      deleteError.value = result.blocking_reason ?? 'La suppression est impossible pour le moment.'
      return
    }
    await authApi.logout()
    await navigateTo('/')
  } catch (e) {
    deleteError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'La suppression a échoué.') : 'La suppression a échoué.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <AccountSection name="securite" title="Connexion et sécurité">
    <AccountSettingRow label="Connexion" value="Avec un code reçu par e-mail" />
    <AccountSettingRow
      label="Mot de passe"
      :value="user?.has_password ? 'Vous en avez un' : 'Aucun'"
      reason="Facultatif : le code par e-mail suffit."
      :action="rowAction(!!user?.has_password)"
      :saved="saved"
      @action="openPassword"
    />
    <AccountSettingRow label="Supprimer mon compte" :reason="deleteReason" action="Supprimer" danger @action="deleteOpen = true; deleteError = ''" />

    <CoreFormModal v-if="passwordOpen" :title="user?.has_password ? 'Changer le mot de passe' : 'Créer un mot de passe'" :busy="saving" :error="error" :disabled="!next || !again" :dirty="!!(current || next || again)" @close="passwordOpen = false" @save="savePassword">
      <div class="flex flex-col gap-3.5">
        <FormsInput v-if="user?.has_password" v-model="current" type="password" label="Mot de passe actuel" autocomplete="current-password" />
        <FormsInput v-model="next" type="password" label="Nouveau mot de passe" hint="8 caractères minimum." autocomplete="new-password" />
        <FormsInput v-model="again" type="password" label="Le même, encore une fois" autocomplete="new-password" />
      </div>
    </CoreFormModal>

    <CoreModal v-if="codes" open title="Notez ces codes de secours" width="480px" dirty @close="codes = null">
      <p class="mb-3.5 mt-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">Ils servent seulement si vous perdez aussi l'accès à votre e-mail. Ils ne seront plus affichés.</p>
      <div class="grid grid-cols-2 gap-2 rounded-md bg-[var(--surface-page)] p-4 font-mono text-[15px] font-bold">
        <span v-for="c in codes" :key="c">{{ c }}</span>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2.5">
          <CoreButton tone="secondary" @click="copyCodes"><span class="inline-flex items-center gap-1.5"><component :is="copied ? Check : Copy" class="h-4 w-4" :stroke-width="1.9" />{{ copied ? 'Copiés' : 'Copier' }}</span></CoreButton>
          <CoreButton @click="codes = null">J'ai noté mes codes</CoreButton>
        </div>
      </template>
    </CoreModal>

    <CoreConfirmModal
      v-if="deleteOpen && canDelete"
      title="Supprimer votre compte ?"
      text="C'est définitif : vous serez déconnecté et ne pourrez plus y accéder."
      confirm="Supprimer"
      keep="Garder mon compte"
      :busy="deleting"
      :error="deleteError"
      @close="deleteOpen = false"
      @confirm="confirmDelete"
    />
    <CoreModal v-else-if="deleteOpen" open title="Supprimer votre compte" width="480px" @close="deleteOpen = false">
      <p v-if="check.state === 'loading'" class="m-0 text-[15px] text-[var(--text-muted)]">Vérification de vos baux et de votre solde…</p>
      <p v-else-if="check.state === 'error'" class="m-0 text-[15px] font-semibold text-danger-fg">
        Impossible de vérifier vos baux et votre solde. <button type="button" class="min-h-11 font-bold underline" @click="$emit('retryCheck')">Réessayer</button>
      </p>
      <template v-else>
        <p class="m-0 text-[15px] text-[var(--text-secondary)]">Ce n'est pas encore possible :</p>
        <ul class="mb-0 mt-2 list-disc pl-5 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
          <li v-for="b in check.blockers" :key="b">{{ b.charAt(0).toUpperCase() + b.slice(1) }}.</li>
        </ul>
      </template>
      <template #footer>
        <div class="flex justify-end"><CoreButton tone="secondary" @click="deleteOpen = false">Fermer</CoreButton></div>
      </template>
    </CoreModal>
  </AccountSection>
</template>
