<script setup lang="ts">
import { Plus } from '@lucide/vue'
import type { ProfileMe, UpdateProfilePayload } from '~/types/profile'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { VERIFICATION_STAGE_BADGE } from '~/utils/kycStatus'
import { addZone, budgetPayload, budgetValue, rowAction, sectionFromTab, VERIFICATION_ACTION, zonesValue } from '~/utils/accountSettings'

/**
 * Profil du locataire en lignes : une ligne par information, avec sa valeur, la raison de la demande
 * et un seul bouton, qui ouvre une fenêtre. Mêmes blocs que les profils propriétaire et artisan
 * (`components/account`).
 */
definePageMeta({ layout: 'locataire' })

const route = useRoute()
const profileApi = useProfileApi()
const leasesBlock = useTenantLeases()
const wallet = useTenantWallet()
const notifications = useNotificationPrefs()

const verification = useVerification()
onMounted(() => { void verification.refreshSubmitted() })
const kycBadge = computed(() => VERIFICATION_STAGE_BADGE[verification.stage.value])

/** Anciens liens à onglets (`?tab=securite`, `?tab=notifs`) : on descend à la bonne section. */
onMounted(() => {
  const section = sectionFromTab(route.query.tab)
  if (section && section !== 'infos') document.getElementById(`section-${section}`)?.scrollIntoView({ block: 'start' })
})

const profile = ref<ProfileMe | null>(null)
const profileState = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
async function loadProfile() {
  if (!profile.value) profileState.value = 'loading'
  try {
    profile.value = await profileApi.fetchMe()
    profileState.value = 'success'
  } catch {
    profileState.value = 'error'
  }
}
onMounted(loadProfile)
function retryLoads() {
  if (profileState.value === 'error') loadProfile()
  if (notifications.state.value === 'error') notifications.load()
}

/* ---- Budget et zones : une fenêtre à la fois ---- */
const editing = ref<'budget' | 'zones' | null>(null)
const saving = ref(false)
const error = ref('')
const budgetMark = useSavedMark()
const zonesMark = useSavedMark()
const budgetMin = ref('')
const budgetMax = ref('')
const zonesDraft = ref<string[]>([])
const zoneInput = ref('')

function open(key: 'budget' | 'zones') {
  error.value = ''
  budgetMin.value = profile.value?.budget_min ?? ''
  budgetMax.value = profile.value?.budget_max ?? ''
  zonesDraft.value = [...(profile.value?.preferred_zones ?? [])]
  zoneInput.value = ''
  editing.value = key
}
async function save(payload: UpdateProfilePayload, mark: () => void) {
  saving.value = true
  error.value = ''
  try {
    await profileApi.update(payload)
    editing.value = null
    mark()
    await loadProfile()
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'enregistrement a échoué.") : "L'enregistrement a échoué."
  } finally {
    saving.value = false
  }
}
function saveBudget() {
  const result = budgetPayload(budgetMin.value, budgetMax.value, { budget_min: profile.value?.budget_min ?? null, budget_max: profile.value?.budget_max ?? null })
  if ('error' in result) { error.value = result.error; return }
  if (!result.payload) { editing.value = null; return }
  return save(result.payload, budgetMark.mark)
}
function pushZone() {
  zonesDraft.value = addZone(zonesDraft.value, zoneInput.value)
  zoneInput.value = ''
}
/** Une zone tapée mais pas encore ajoutée n'est pas perdue. */
function saveZones() {
  return save({ preferred_zones: addZone(zonesDraft.value, zoneInput.value) }, zonesMark.mark)
}

/**
 * Suppression du compte : l'API refuse tant qu'un bail est actif ou que le solde n'est pas à zéro
 * (`deletion-eligibility`). On le dit avant, avec les données déjà chargées.
 */
onMounted(() => {
  leasesBlock.ensureLoaded()
  wallet.ensureLoaded()
})
const deletionCheck = computed(() => {
  const states = [leasesBlock.state.value, wallet.state.value] as string[]
  const blockers: string[] = []
  const active = leasesBlock.leases.value.filter(l => l.status === 'active')
  if (active.length) blockers.push(`${active.length > 1 ? `${active.length} baux sont actifs` : 'un bail est actif'} (${active.map(l => l.unit?.name ?? 'logement').join(', ')}) : il doit être terminé`)
  if (wallet.state.value === 'success' && wallet.balanceTotal.value !== 0) blockers.push(`votre solde est de ${formatFcfa(wallet.balanceTotal.value)} : il doit être ramené à zéro (retrait)`)
  const state = states.includes('error') ? 'error' as const : states.some(s => s === 'loading' || s === 'idle') ? 'loading' as const : 'ready' as const
  return { state, blockers }
})
function retryDeletionCheck() {
  if (leasesBlock.state.value === 'error') leasesBlock.reload()
  if (wallet.state.value === 'error') wallet.reload()
}
</script>

<template>
  <DataColumns class="animate-[im-fade_.3s_ease_backwards]">
    <!-- Un seul bandeau si le profil ou les réglages n'ont pas chargé (audit D7). -->
    <FeedbackPartialError v-if="profileState === 'error' || notifications.state.value === 'error'" @retry="retryLoads" />
    <AccountPhoto subtitle="Locataire" />

    <AccountSection name="infos" title="Informations personnelles">
      <AccountIdentityRows name-reason="Le nom que voient les propriétaires." email-reason="Sert à vous connecter. Donnez-le au propriétaire pour qu’il crée votre bail." />
      <div v-if="profileState === 'loading' || profileState === 'idle'" class="py-4"><DataSkeletonCard :height="150" :lines="0" /></div>
      <p v-else-if="!profile" class="mb-0 py-4 text-[15px] text-[var(--text-muted)]">Le reste de votre profil n'est pas disponible pour le moment.</p>
      <template v-else>
        <AccountSecretRow field="full_name" label="Nom légal" :masked="profile.full_name_masked" reason="Le même que sur votre pièce d’identité." placeholder="Ex. Sèdjro Aholou" clearable @saved="loadProfile" />
        <AccountSecretRow field="profession" label="Profession" :masked="profile.profession_masked" reason="Facultatif." placeholder="Ex. Commerçante" clearable @saved="loadProfile" />
        <AccountSecretRow field="emergency_contact" label="Contact d’urgence" :masked="profile.emergency_contact_masked" reason="Une personne à prévenir en cas de problème. Facultatif." placeholder="Ex. +229 97 00 00 00" mono clearable @saved="loadProfile" />
        <AccountSettingRow label="Budget" :value="budgetValue(profile.budget_min, profile.budget_max)" reason="Ce que vous pouvez payer par mois. Facultatif." :action="rowAction(!!(profile.budget_min || profile.budget_max))" :saved="budgetMark.saved.value" @action="open('budget')" />
        <AccountSettingRow label="Zones où vous cherchez" :value="zonesValue(profile.preferred_zones)" reason="Quartiers ou villes. Facultatif." :action="rowAction(!!profile.preferred_zones?.length)" :saved="zonesMark.saved.value" @action="open('zones')" />
      </template>
    </AccountSection>

    <CoreFormModal v-if="editing === 'budget'" title="Budget par mois" :busy="saving" :error="error" dirty @close="editing = null" @save="saveBudget">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormsMoneyInput v-model="budgetMin" label="Au moins" placeholder="Ex. 40 000" />
        <FormsMoneyInput v-model="budgetMax" label="Au plus" placeholder="Ex. 90 000" />
      </div>
      <p class="mb-0 mt-2 text-[14px] text-[var(--text-faint)]">Videz une case pour l'effacer.</p>
    </CoreFormModal>
    <CoreFormModal v-if="editing === 'zones'" title="Zones où vous cherchez" :busy="saving" :error="error" dirty @close="editing = null" @save="saveZones">
      <div v-if="zonesDraft.length" class="mb-3.5 flex flex-wrap gap-2">
        <FormsChip v-for="z in zonesDraft" :key="z" active removable @remove="zonesDraft = zonesDraft.filter(x => x !== z)">{{ z }}</FormsChip>
      </div>
      <div class="flex items-end gap-2">
        <FormsInput v-model="zoneInput" class="min-w-0 flex-1" label="Ajouter un quartier ou une ville" placeholder="Ex. Fidjrossè" @keydown.enter.prevent="pushZone" />
        <CoreButton type="button" tone="secondary" class="h-12" :disabled="!zoneInput.trim()" @click="pushZone"><span class="inline-flex items-center gap-1"><Plus class="h-4 w-4" :stroke-width="2.2" />Ajouter</span></CoreButton>
      </div>
    </CoreFormModal>

    <template #side>
      <AccountSection name="verification" title="Vérification d'identité">
        <AccountSettingRow label="Pièce d'identité" reason="Obligatoire pour demander une visite, candidater ou signer un bail." :action="VERIFICATION_ACTION[verification.stage.value]" to="/kyc">
          <template #value><CoreBadge :tone="kycBadge.tone">{{ kycBadge.label }}</CoreBadge></template>
        </AccountSettingRow>
      </AccountSection>
      <AccountSecuritySection delete-reason="Définitif. Possible une fois vos baux terminés et votre solde à zéro." :check="deletionCheck" @retry-check="retryDeletionCheck" />
      <AccountNotificationsSection :block="notifications" email-hint="Loyers, messages, mises à jour de compte" />
      <section class="rounded-card bg-green-50 p-5 sm:px-6">
        <h2 class="m-0 text-[16px] font-bold text-green-900">Ce que voit un propriétaire</h2>
        <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Votre nom affiché, votre photo et le badge «&nbsp;Identité vérifiée&nbsp;». Vos coordonnées lui sont montrées s'il retient votre candidature. Le nom légal, la profession et le contact d'urgence restent chiffrés.</p>
      </section>
    </template>
  </DataColumns>
</template>
