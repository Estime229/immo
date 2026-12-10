<script setup lang="ts">
import { Camera, Check, Copy, Plus, X } from '@lucide/vue'
import type { NotificationChannel, NotificationPreferences, ProfileMe } from '~/types/profile'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { VERIFICATION_STAGE_BADGE } from '~/utils/kycStatus'
import { prepareAvatarUpload } from '~/utils/uploadFile'
import { applyMoneyInput, formatMoneyInput } from '~/utils/moneyInput'
import { validateSignup } from '~/utils/onboarding'
import { addZone, budgetPayload, budgetValue, rowAction, secretPayload, secretValue, sectionFromTab, VERIFICATION_ACTION, zonesValue, type SecretKey } from '~/utils/accountSettings'

/**
 * Profil du locataire en lignes, sur le modèle des paramètres d'Airbnb (audit F8) : une ligne par
 * information, avec sa valeur, la raison de la demande et un seul bouton (« Modifier », « Ajouter »).
 * Une ligne à la fois s'ouvre pour être modifiée. Avant : trois onglets, des formulaires toujours
 * ouverts et un seul bouton « Enregistrer » pour sept champs.
 */
definePageMeta({ layout: 'locataire' })

const route = useRoute()
const currentUser = useAuthUser()
const authApi = useAuthApi()
const profileApi = useProfileApi()
const settingsApi = useSettingsApi()
const userApi = useUserApi()
const leasesBlock = useTenantLeases()
const wallet = useTenantWallet()

const displayName = computed(() => {
  const u = currentUser.value
  if (!u) return ''
  const name = `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim()
  return name || u.email
})

const verification = useVerification()
onMounted(() => { void verification.refreshSubmitted() })
const kycBadge = computed(() => VERIFICATION_STAGE_BADGE[verification.stage.value])

/** Anciens liens à onglets (`?tab=securite`, `?tab=notifs`) : on descend à la bonne section. */
onMounted(() => {
  const section = sectionFromTab(route.query.tab)
  if (section && section !== 'infos') document.getElementById(`section-${section}`)?.scrollIntoView({ block: 'start' })
})

/* ---- Photo de profil ---- */
const avatarUploading = ref(false)
const avatarError = ref('')
const avatarInput = ref<HTMLInputElement | null>(null)
async function onAvatarSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  avatarUploading.value = true
  avatarError.value = ''
  try {
    const ready = await prepareAvatarUpload(file)
    if (ready.error || !ready.file) { avatarError.value = ready.error ?? "La photo n'a pas pu être préparée."; return }
    await userApi.uploadAvatar(ready.file)
    await authApi.fetchMe()
  } catch (err) {
    avatarError.value = err instanceof ApiRequestError ? errorText(err.mapped, "L'envoi de la photo a échoué.") : "L'envoi de la photo a échoué."
  } finally {
    avatarUploading.value = false
    if (avatarInput.value) avatarInput.value.value = ''
  }
}

/* ---- Profil (nom légal, profession, contact d'urgence, budget, zones) ---- */
const profile = ref<ProfileMe | null>(null)
const profileState = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
async function loadProfile() {
  profileState.value = 'loading'
  try {
    profile.value = await profileApi.fetchMe()
    profileState.value = 'success'
  } catch {
    profileState.value = 'error'
  }
}
onMounted(loadProfile)

/**
 * Champs chiffrés côté serveur : jamais réaffichés, seulement « Renseigné ». La raison de chaque
 * demande est écrite sous la ligne.
 */
const SECRET_FIELDS: { key: SecretKey; label: string; reason: string; placeholder: string; mono?: boolean; masked: (p: ProfileMe) => string | null }[] = [
  { key: 'full_name', label: 'Nom légal', reason: 'Le même que sur votre pièce d’identité.', placeholder: 'Ex. Sèdjro Aholou', masked: p => p.full_name_masked },
  { key: 'profession', label: 'Profession', reason: 'Facultatif.', placeholder: 'Ex. Commerçante', masked: p => p.profession_masked },
  { key: 'emergency_contact', label: 'Contact d’urgence', reason: 'Une personne à prévenir en cas de problème. Facultatif.', placeholder: 'Ex. +229 97 00 00 00', mono: true, masked: p => p.emergency_contact_masked }
]

/* ---- Une ligne ouverte à la fois ---- */
type RowKey = 'name' | SecretKey | 'budget' | 'zones' | 'password' | 'delete'
const editing = ref<RowKey | null>(null)
const rowError = ref('')
const saving = ref(false)
/** Ligne enregistrée à l'instant : « Enregistré » s'affiche quelques secondes à côté de sa valeur. */
const savedRow = ref<RowKey | null>(null)
let savedTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(savedTimer))

const firstName = ref('')
const lastName = ref('')
const secretDraft = ref('')
const secretClear = ref(false)
const budgetMin = ref('')
const budgetMax = ref('')
const zonesDraft = ref<string[]>([])
const zoneInput = ref('')

function startEdit(key: RowKey) {
  editing.value = key
  rowError.value = ''
  savedRow.value = null
  if (key === 'name') {
    firstName.value = currentUser.value?.first_name ?? ''
    lastName.value = currentUser.value?.last_name ?? ''
  } else if (key === 'budget') {
    budgetMin.value = profile.value?.budget_min ?? ''
    budgetMax.value = profile.value?.budget_max ?? ''
  } else if (key === 'zones') {
    zonesDraft.value = [...(profile.value?.preferred_zones ?? [])]
    zoneInput.value = ''
  } else if (key === 'password') {
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    recoveryCodes.value = null
  } else if (key === 'delete') {
    deleteError.value = ''
  } else {
    secretDraft.value = ''
    secretClear.value = false
  }
}
function cancelEdit() {
  editing.value = null
  rowError.value = ''
}
function markSaved(key: RowKey) {
  editing.value = null
  savedRow.value = key
  clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { savedRow.value = null }, 3500)
}
function failText(e: unknown) {
  return e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
}
/** Enregistre une ligne : `run` fait l'appel ; l'erreur s'affiche sous le formulaire de la ligne. */
async function save(key: RowKey, run: () => Promise<unknown>) {
  saving.value = true
  rowError.value = ''
  try {
    await run()
    markSaved(key)
  } catch (e) {
    rowError.value = failText(e)
  } finally {
    saving.value = false
  }
}

function saveName() {
  rowError.value = validateSignup({ firstName: firstName.value, lastName: lastName.value }) ?? ''
  if (rowError.value) return
  return save('name', async () => {
    await userApi.updateIdentity({ first_name: firstName.value.trim(), last_name: lastName.value.trim() })
    await authApi.fetchMe()
  })
}

function saveSecret(key: SecretKey) {
  const payload = secretPayload(key, secretDraft.value, secretClear.value)
  if (!payload) {
    rowError.value = 'Écrivez la nouvelle valeur, ou appuyez sur Annuler.'
    return
  }
  return save(key, async () => {
    await profileApi.update(payload)
    await loadProfile()
  })
}

function onBudgetInput(which: 'min' | 'max', e: Event) {
  const digits = applyMoneyInput(e)
  if (which === 'min') budgetMin.value = digits
  else budgetMax.value = digits
}
function saveBudget() {
  const result = budgetPayload(budgetMin.value, budgetMax.value, { budget_min: profile.value?.budget_min ?? null, budget_max: profile.value?.budget_max ?? null })
  if ('error' in result) {
    rowError.value = result.error
    return
  }
  const payload = result.payload
  if (!payload) {
    cancelEdit()
    return
  }
  return save('budget', async () => {
    await profileApi.update(payload)
    await loadProfile()
  })
}

function pushZone() {
  zonesDraft.value = addZone(zonesDraft.value, zoneInput.value)
  zoneInput.value = ''
}
function saveZones() {
  // Une zone tapée mais pas encore ajoutée n'est pas perdue.
  const zones = addZone(zonesDraft.value, zoneInput.value)
  return save('zones', async () => {
    await profileApi.update({ preferred_zones: zones })
    await loadProfile()
  })
}

/* ---- E-mail : copié pour le donner au propriétaire, qui s'en sert pour créer le bail ---- */
const idCopied = ref(false)
async function copyId() {
  try {
    await navigator.clipboard.writeText(currentUser.value?.email ?? '')
    idCopied.value = true
    setTimeout(() => { idCopied.value = false }, 2000)
  } catch {
    idCopied.value = false
  }
}

/* ---- Mot de passe (facultatif : le code par e-mail suffit pour entrer) ---- */
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
/** Codes de secours affichés une seule fois, sous la ligne, jusqu'à « J'ai noté mes codes ». */
const recoveryCodes = ref<string[] | null>(null)

function savePassword() {
  if (newPassword.value.length < 8) {
    rowError.value = 'Le mot de passe doit contenir au moins 8 caractères.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    rowError.value = 'Les mots de passe ne correspondent pas.'
    return
  }
  return save('password', async () => {
    const result = await authApi.setPassword({
      new_password: newPassword.value,
      current_password: currentUser.value?.has_password ? currentPassword.value : undefined
    })
    recoveryCodes.value = result.recovery_codes?.length ? result.recovery_codes : null
    if (currentUser.value) currentUser.value.has_password = true
  })
}

const codesCopied = ref(false)
async function copyCodes() {
  if (!recoveryCodes.value) return
  try {
    await navigator.clipboard.writeText(recoveryCodes.value.join('\n'))
    codesCopied.value = true
    setTimeout(() => { codesCopied.value = false }, 2500)
  } catch {
    codesCopied.value = false
  }
}

/* ---- Suppression du compte ---- */
/**
 * L'API refuse (sans erreur HTTP : statut `blocked` + motif) tant qu'un bail est actif ou que le solde
 * n'est pas à zéro (`deletion-eligibility`). On le dit avant, avec les données déjà chargées.
 */
onMounted(() => {
  leasesBlock.ensureLoaded()
  wallet.ensureLoaded()
})
const deletionBlockers = computed(() => {
  const out: string[] = []
  const active = leasesBlock.leases.value.filter(l => l.status === 'active')
  if (active.length) out.push(`${active.length > 1 ? `${active.length} baux sont actifs` : 'un bail est actif'} (${active.map(l => l.unit?.name ?? 'logement').join(', ')}) : il doit être terminé`)
  if (wallet.state.value === 'success' && wallet.balanceTotal.value !== 0) out.push(`votre solde est de ${formatFcfa(wallet.balanceTotal.value)} : il doit être ramené à zéro (retrait)`)
  return out
})
const deletionCheckState = computed(() => {
  if (leasesBlock.state.value === 'error' || wallet.state.value === 'error') return 'error'
  if (['loading', 'idle'].includes(leasesBlock.state.value) || ['loading', 'idle'].includes(wallet.state.value)) return 'loading'
  return 'ready'
})
function retryDeletionCheck() {
  if (leasesBlock.state.value === 'error') leasesBlock.reload()
  if (wallet.state.value === 'error') wallet.reload()
}
const deleting = ref(false)
const deleteError = ref('')
async function confirmDelete() {
  deleting.value = true
  deleteError.value = ''
  try {
    const result = await userApi.deleteAccount() as { status: string; message: string; blocking_reason?: string | null }
    // Refus de l'API (bail actif, solde non nul…) : réponse 200 avec un motif — on ne déconnecte pas.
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

/* ---- Notifications : préférences par canal ---- */
const notifPrefs = ref<NotificationPreferences | null>(null)
function retryLoads() {
  if (profileState.value === 'error') loadProfile()
  if (notifState.value === 'error') loadNotifPrefs()
}
const notifState = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
async function loadNotifPrefs() {
  notifState.value = 'loading'
  try {
    notifPrefs.value = await settingsApi.fetchNotificationPrefs()
    notifState.value = 'success'
  } catch {
    notifState.value = 'error'
  }
}
onMounted(loadNotifPrefs)

const CHANNEL_DEFS: { key: NotificationChannel; label: string; hint: string }[] = [
  { key: 'email', label: 'E-mail', hint: 'Loyers, messages, mises à jour de compte' },
  { key: 'sms', label: 'SMS', hint: 'Alertes importantes uniquement' },
  { key: 'push', label: 'Notifications push', hint: 'Sur cet appareil, en temps réel' }
]
const togglingChannel = ref<NotificationChannel | null>(null)
const channelError = ref<{ key: NotificationChannel; text: string } | null>(null)
async function toggleChannel(channel: NotificationChannel) {
  if (!notifPrefs.value || togglingChannel.value) return
  const next = !notifPrefs.value[channel]
  togglingChannel.value = channel
  channelError.value = null
  try {
    await settingsApi.toggleNotificationChannel(channel, next)
    notifPrefs.value[channel] = next
  } catch (e) {
    channelError.value = { key: channel, text: e instanceof ApiRequestError ? errorText(e.mapped, "Le réglage n'a pas pu être enregistré.") : "Le réglage n'a pas pu être enregistré." }
  } finally {
    togglingChannel.value = null
  }
}

const SECTION_CLASS = 'scroll-mt-[90px] rounded-2xl border border-[var(--border-subtle)] bg-white px-5 pb-1 pt-5 sm:px-6'
const MONEY_INPUT_CLASS = 'h-[46px] w-full rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] px-[15px] font-mono text-[16px] outline-none'
</script>

<template>
  <div class="grid max-w-[680px] animate-[im-fade_.3s_ease_backwards] grid-cols-1 items-start gap-5 xl:max-w-[1060px] xl:grid-cols-[minmax(0,680px)_300px] xl:justify-between">
    <div class="flex min-w-0 flex-col gap-5">
      <!-- Un seul bandeau si le profil ou les réglages n'ont pas chargé (audit D7) ; la vérification avant suppression garde son message, affiché à la demande. -->
      <FeedbackPartialError v-if="profileState === 'error' || notifState === 'error'" @retry="retryLoads" />
      <!-- Photo, nom et rôle -->
      <section class="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white p-5 sm:px-6">
        <div class="relative flex-none">
          <CoreAvatar :name="displayName" :avatar-url="currentUser?.avatar_url" :size="72" color="var(--color-green-700)" />
          <span class="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-pill border-2 border-white bg-green-600 text-white" aria-hidden="true">
            <span v-if="avatarUploading" class="text-[12px] font-bold">…</span>
            <Camera v-else class="h-3.5 w-3.5" :stroke-width="2" />
          </span>
        </div>
        <div class="min-w-0 flex-1">
          <p class="m-0 font-display text-xl font-bold tracking-[-.02em] [overflow-wrap:anywhere]">{{ displayName }}</p>
          <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">Locataire</p>
          <label class="mt-1 inline-flex min-h-[40px] cursor-pointer items-center text-[15px] font-bold text-green-700 underline underline-offset-[3px]" :class="{ 'pointer-events-none opacity-60': avatarUploading }">
            {{ avatarUploading ? 'Envoi de la photo…' : currentUser?.avatar_url ? 'Changer la photo' : 'Ajouter une photo' }}
            <input ref="avatarInput" type="file" accept="image/*" class="hidden" :disabled="avatarUploading" @change="onAvatarSelected">
          </label>
          <p v-if="avatarError" class="m-0 text-[14px] font-semibold text-danger-fg">{{ avatarError }}</p>
        </div>
      </section>

      <!-- Informations personnelles -->
      <section id="section-infos" :class="SECTION_CLASS">
        <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">Informations personnelles</h2>

        <AccountSettingRow
          label="Nom affiché"
          :value="displayName"
          reason="Le nom que voient les propriétaires."
          action="Modifier"
          :editing="editing === 'name'"
          :locked="!!editing && editing !== 'name'"
          :saved="savedRow === 'name'"
          @action="startEdit('name')"
          @cancel="cancelEdit"
        >
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormsInput v-model="firstName" label="Prénom" placeholder="Sèdjro" />
            <FormsInput v-model="lastName" label="Nom" placeholder="Aholou" />
          </div>
          <p v-if="rowError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ rowError }}</p>
          <CoreButton class="mt-3.5" :disabled="saving" @click="saveName">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
        </AccountSettingRow>

        <AccountSettingRow
          label="E-mail"
          :value="currentUser?.email"
          reason="Sert à vous connecter. Donnez-le au propriétaire pour qu’il crée votre bail."
          :action="idCopied ? 'Copié' : 'Copier'"
          :locked="!!editing"
          @action="copyId"
        />

        <AccountSettingRow v-if="currentUser?.phone_number" label="Téléphone" :locked="!!editing">
          <template #value><span class="font-mono">{{ currentUser.phone_number }}</span></template>
        </AccountSettingRow>

        <div v-if="profileState === 'loading' || profileState === 'idle'" class="py-4">
          <DataSkeletonCard :height="150" :lines="0" />
        </div>
        <p v-else-if="profileState === 'error'" class="mb-0 py-4 text-[15px] text-[var(--text-muted)]">Le reste de votre profil n'est pas disponible pour le moment.</p>
        <template v-else-if="profile">
          <AccountSettingRow
            v-for="f in SECRET_FIELDS"
            :key="f.key"
            :label="f.label"
            :value="secretValue(f.masked(profile))"
            :reason="f.reason"
            :action="rowAction(!!f.masked(profile))"
            :editing="editing === f.key"
            :locked="!!editing && editing !== f.key"
            :saved="savedRow === f.key"
            @action="startEdit(f.key)"
            @cancel="cancelEdit"
          >
            <FormsInput
              v-model="secretDraft"
              :aria-label="f.label"
              :placeholder="secretClear ? 'Sera effacé' : f.placeholder"
              :mono="f.mono"
              :disabled="secretClear"
              :hint="f.masked(profile) && !secretClear ? 'Pour garder la valeur enregistrée, appuyez sur Annuler.' : undefined"
            />
            <button
              v-if="f.masked(profile)"
              type="button"
              class="mt-1.5 min-h-[36px] text-[14px] font-bold"
              :class="secretClear ? 'text-green-700' : 'text-[var(--text-muted)] underline'"
              @click="secretClear = !secretClear; secretDraft = ''"
            >{{ secretClear ? 'Ne pas effacer' : 'Effacer la valeur enregistrée' }}</button>
            <p v-if="rowError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ rowError }}</p>
            <CoreButton class="mt-3.5 block" :disabled="saving" @click="saveSecret(f.key)">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
          </AccountSettingRow>

          <AccountSettingRow
            label="Budget"
            :value="budgetValue(profile.budget_min, profile.budget_max)"
            reason="Ce que vous pouvez payer par mois. Facultatif."
            :action="rowAction(!!(profile.budget_min || profile.budget_max))"
            :editing="editing === 'budget'"
            :locked="!!editing && editing !== 'budget'"
            :saved="savedRow === 'budget'"
            @action="startEdit('budget')"
            @cancel="cancelEdit"
          >
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="mb-[7px] block text-[14px] font-bold">Au moins (FCFA)</span>
                <input :value="formatMoneyInput(budgetMin)" inputmode="numeric" placeholder="Ex. 40 000" :class="MONEY_INPUT_CLASS" @input="onBudgetInput('min', $event)">
              </label>
              <label class="block">
                <span class="mb-[7px] block text-[14px] font-bold">Au plus (FCFA)</span>
                <input :value="formatMoneyInput(budgetMax)" inputmode="numeric" placeholder="Ex. 90 000" :class="MONEY_INPUT_CLASS" @input="onBudgetInput('max', $event)">
              </label>
            </div>
            <p class="mb-0 mt-2 text-[14px] text-[var(--text-faint)]">Videz une case pour l'effacer.</p>
            <p v-if="rowError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ rowError }}</p>
            <CoreButton class="mt-3.5" :disabled="saving" @click="saveBudget">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
          </AccountSettingRow>

          <AccountSettingRow
            label="Zones où vous cherchez"
            :value="zonesValue(profile.preferred_zones)"
            reason="Quartiers ou villes. Facultatif."
            :action="rowAction(!!profile.preferred_zones?.length)"
            :editing="editing === 'zones'"
            :locked="!!editing && editing !== 'zones'"
            :saved="savedRow === 'zones'"
            @action="startEdit('zones')"
            @cancel="cancelEdit"
          >
            <div class="flex flex-wrap items-center gap-2">
              <FormsChip v-for="z in zonesDraft" :key="z" active removable @remove="zonesDraft = zonesDraft.filter(x => x !== z)">{{ z }}</FormsChip>
              <div class="flex items-center gap-1.5">
                <input v-model="zoneInput" placeholder="Ex. Fidjrossè" aria-label="Ajouter une zone" class="h-[42px] w-[180px] rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[16px] font-semibold outline-none" @keydown.enter.prevent="pushZone">
                <button type="button" class="inline-flex h-[42px] items-center gap-1 rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[15px] font-bold text-green-700 disabled:opacity-50" :disabled="!zoneInput.trim()" @click="pushZone"><Plus class="h-4 w-4" :stroke-width="2.2" />Ajouter</button>
              </div>
            </div>
            <p v-if="rowError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ rowError }}</p>
            <CoreButton class="mt-3.5" :disabled="saving" @click="saveZones">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
          </AccountSettingRow>
        </template>
      </section>

      <!-- Vérification d'identité -->
      <section id="section-verification" :class="SECTION_CLASS">
        <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">Vérification d'identité</h2>
        <AccountSettingRow
          label="Pièce d'identité"
          reason="Obligatoire pour demander une visite ou candidater."
          :action="VERIFICATION_ACTION[verification.stage.value]"
          to="/kyc"
          :locked="!!editing"
        >
          <template #value><CoreBadge :tone="kycBadge.tone">{{ kycBadge.label }}</CoreBadge></template>
        </AccountSettingRow>
      </section>

      <!-- Connexion et sécurité -->
      <section id="section-securite" :class="SECTION_CLASS">
        <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">Connexion et sécurité</h2>
        <AccountSettingRow label="Connexion" value="Avec un code reçu par e-mail" :locked="!!editing" />

        <AccountSettingRow
          label="Mot de passe"
          :value="currentUser?.has_password ? 'Vous en avez un' : 'Aucun'"
          reason="Facultatif : le code par e-mail suffit."
          :action="rowAction(!!currentUser?.has_password)"
          :editing="editing === 'password'"
          :locked="!!editing && editing !== 'password'"
          :saved="savedRow === 'password'"
          @action="startEdit('password')"
          @cancel="cancelEdit"
        >
          <div class="flex flex-col gap-3.5">
            <FormsInput v-if="currentUser?.has_password" v-model="currentPassword" type="password" label="Mot de passe actuel" />
            <FormsInput v-model="newPassword" type="password" label="Nouveau mot de passe" hint="8 caractères minimum." />
            <FormsInput v-model="confirmPassword" type="password" label="Le même, encore une fois" />
          </div>
          <p v-if="rowError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ rowError }}</p>
          <CoreButton class="mt-3.5" :disabled="saving || !newPassword" @click="savePassword">{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</CoreButton>
          <template #after>
            <div v-if="recoveryCodes && editing !== 'password'" class="mt-3.5 rounded-md border border-[var(--border-default)] bg-[var(--surface-page)] p-4">
              <p class="m-0 text-[15px] font-bold">Notez ces codes de secours</p>
              <p class="mb-3 mt-1 text-[14px] leading-[1.5] text-[var(--text-muted)]">Ils servent seulement si vous perdez aussi l'accès à votre e-mail. Ils ne seront plus affichés.</p>
              <div class="grid grid-cols-2 gap-2 font-mono text-[14px] font-bold">
                <span v-for="c in recoveryCodes" :key="c">{{ c }}</span>
              </div>
              <div class="mt-3.5 flex flex-wrap gap-2.5">
                <CoreButton size="sm" tone="secondary" @click="copyCodes">
                  <span class="inline-flex items-center gap-1.5"><Check v-if="codesCopied" class="h-4 w-4 text-ok-fg" :stroke-width="2.2" /><Copy v-else class="h-4 w-4" :stroke-width="1.9" />{{ codesCopied ? 'Codes copiés' : 'Copier les codes' }}</span>
                </CoreButton>
                <CoreButton size="sm" @click="recoveryCodes = null">J'ai noté mes codes</CoreButton>
              </div>
            </div>
          </template>
        </AccountSettingRow>

        <AccountSettingRow
          label="Supprimer mon compte"
          reason="Définitif. Possible une fois vos baux terminés et votre solde à zéro."
          action="Supprimer"
          danger
          :editing="editing === 'delete'"
          :locked="!!editing && editing !== 'delete'"
          @action="startEdit('delete')"
          @cancel="cancelEdit"
        >
          <p v-if="deletionCheckState === 'loading'" class="m-0 text-[14px] text-[var(--text-faint)]">Vérification de vos baux et de votre solde…</p>
          <p v-else-if="deletionCheckState === 'error'" class="m-0 text-[14px] font-semibold text-danger-fg">
            Impossible de vérifier vos baux et votre solde. <button type="button" class="font-bold underline" @click="retryDeletionCheck">Réessayer</button>
          </p>
          <ul v-else-if="deletionBlockers.length" class="m-0 list-disc pl-5 text-[14px] leading-[1.6] text-warn-fg-deep">
            <li v-for="b in deletionBlockers" :key="b">{{ b.charAt(0).toUpperCase() + b.slice(1) }}.</li>
          </ul>
          <CoreInlineConfirm
            v-else
            tone="danger"
            message="Supprimer définitivement votre compte ? Vous serez déconnecté et ne pourrez plus y accéder."
            confirm-label="Supprimer"
            cancel-label="Garder mon compte"
            :loading="deleting"
            @confirm="confirmDelete"
            @cancel="cancelEdit"
          />
          <p v-if="deleteError" class="mb-0 mt-2.5 text-[14px] font-semibold text-danger-fg">{{ deleteError }}</p>
        </AccountSettingRow>
      </section>

      <!-- Notifications -->
      <section id="section-notifications" :class="SECTION_CLASS">
        <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">Notifications</h2>
        <p class="mb-1 mt-1 text-[15px] text-[var(--text-muted)]">Chaque réglage s'applique aussitôt.</p>
        <div v-if="notifState === 'loading' || notifState === 'idle'" class="py-4">
          <DataSkeletonCard :height="120" :lines="0" />
        </div>
        <p v-else-if="notifState === 'error'" class="mb-0 py-4 text-[15px] text-[var(--text-muted)]">Vos réglages ne sont pas disponibles pour le moment.</p>
        <template v-else-if="notifPrefs">
          <div v-for="c in CHANNEL_DEFS" :key="c.key" class="border-b border-sand-200 py-4 last:border-b-0">
            <FormsToggle
              :class="togglingChannel === c.key ? 'pointer-events-none opacity-60' : ''"
              :model-value="!!notifPrefs[c.key]"
              :label="c.label"
              :hint="c.hint"
              @update:model-value="toggleChannel(c.key)"
            />
            <p v-if="channelError?.key === c.key" class="mb-0 mt-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-danger-fg"><X class="h-3.5 w-3.5" :stroke-width="2.2" />{{ channelError.text }}</p>
          </div>
        </template>
      </section>
    </div>

    <!-- Ce que voient les autres : à droite sur grand écran, en bas sur téléphone -->
    <aside class="flex flex-col gap-4 rounded-2xl border border-green-100 bg-green-50 p-5 sm:px-6 xl:sticky xl:top-[94px]">
      <div>
        <h2 class="m-0 text-[16px] font-bold text-green-900">Ce que voit un propriétaire</h2>
        <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Votre nom affiché, votre photo et le badge «&nbsp;Identité vérifiée&nbsp;». Vos coordonnées lui sont montrées s'il retient votre candidature.</p>
      </div>
      <div class="border-t border-green-100 pt-4">
        <h2 class="m-0 text-[16px] font-bold text-green-900">Ce qui reste secret</h2>
        <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Nom légal, profession et contact d'urgence sont chiffrés. Ils ne sont jamais réaffichés, même ici.</p>
      </div>
    </aside>
  </div>
</template>
