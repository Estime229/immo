<script setup lang="ts">
import { ExternalLink } from '@lucide/vue'
import type { ProfileMe } from '~/types/profile'
import { sectionFromTab, VERIFICATION_ACTION } from '~/utils/accountSettings'
import { deriveVerificationNotice, VERIFICATION_STAGE_BADGE, verificationLink } from '~/utils/kycStatus'
import { validateIfu, validateRccm } from '~/utils/onboarding'
import { roleLabel } from '~/utils/roleRoutes'

/**
 * Profil pro sur une seule page, en lignes, comme celui du locataire : une information, un bouton qui
 * ouvre une fenêtre. Les anciens onglets (`?tab=securite`) mènent à la bonne section.
 */
definePageMeta({ layout: 'pro' })

const route = useRoute()
const currentUser = useAuthUser()
const profileApi = useProfileApi()
const notifications = useNotificationPrefs()

const profile = ref<ProfileMe | null>(null)
const profileState = ref<'loading' | 'success' | 'error'>('loading')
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
onMounted(() => {
  const section = sectionFromTab(route.query.tab)
  if (section && section !== 'infos') document.getElementById(`section-${section}`)?.scrollIntoView({ block: 'start' })
})

const KYB: Record<string, { label: string; tone: 'ok' | 'warn' | 'danger' | 'info' }> = {
  pending: { label: "En cours d'examen", tone: 'info' },
  approved: { label: 'Vérifiée', tone: 'ok' },
  rejected: { label: 'Refusée', tone: 'danger' }
}
const kyb = computed(() => KYB[profile.value?.landlord_kyb_status ?? ''])

/**
 * Vérification d'identité : même étape que les bandeaux de l'espace (`useVerification`, fondée sur
 * `is_verified`) — `kyc_status` seul repasse à `pending` à chaque modification du profil (#7) et ne
 * dit pas si un dossier existe.
 */
const verification = useVerification()
onMounted(() => { void verification.refreshSubmitted() })
const kycBadge = computed(() => VERIFICATION_STAGE_BADGE[verification.stage.value])
const kycReason = computed(() => deriveVerificationNotice(verification.stage.value, 'pro')?.text ?? 'Vous pouvez publier vos biens et demander un artisan.')
</script>

<template>
  <DataColumns class="animate-[im-fade_.3s_ease_backwards]">
    <FeedbackPartialError v-if="profileState === 'error' || notifications.state.value === 'error'" @retry="retryLoads" />
    <AccountPhoto :subtitle="currentUser ? roleLabel(currentUser.role) : ''">
      <NuxtLink v-if="currentUser" :to="`/vitrine/${currentUser.id}`" target="_blank" class="mr-5 inline-flex min-h-[40px] items-center gap-1.5 text-[15px] font-bold text-green-700 underline underline-offset-[3px]">Voir ma vitrine <ExternalLink class="h-4 w-4" :stroke-width="1.9" /></NuxtLink>
    </AccountPhoto>

    <AccountSection name="infos" title="Informations">
      <AccountIdentityRows name-reason="Le nom que voient les locataires et votre vitrine." email-reason="Sert à vous connecter et à recevoir nos messages." />
      <div v-if="profileState === 'loading'" class="py-4"><DataSkeletonCard :height="150" :lines="0" /></div>
      <p v-else-if="!profile" class="mb-0 py-4 text-[15px] text-[var(--text-muted)]">Le reste de votre profil n'est pas disponible pour le moment.</p>
      <template v-else>
        <AccountSecretRow field="full_name" label="Nom légal" :masked="profile.full_name_masked" reason="Le même que sur votre pièce d’identité." placeholder="Ex. Koffi Dossou" @saved="loadProfile" />
        <AccountSecretRow field="company" label="Raison sociale" :masked="profile.company_masked" reason="Seulement si vous louez au nom d’une société." placeholder="Ex. Agence Étoile Cotonou" @saved="loadProfile" />
        <AccountSecretRow field="ifu" label="IFU" :masked="profile.ifu_masked" reason="13 chiffres." placeholder="Ex. 3202012345678" mono :validate="validateIfu" @saved="loadProfile" />
        <AccountSecretRow field="rccm" label="RCCM" :masked="profile.rccm_masked" reason="Format béninois, par ex. RB/COT/25 A 1234." placeholder="Ex. RB/COT/25 A 1234" mono :validate="validateRccm" @saved="loadProfile" />
      </template>
    </AccountSection>

    <template #side>
      <AccountSection name="verification" title="Vérification">
        <AccountSettingRow label="Identité" :reason="kycReason" :action="VERIFICATION_ACTION[verification.stage.value]" :to="verificationLink('/pro/profil?tab=verification')">
          <template #value><CoreBadge :tone="kycBadge.tone">{{ kycBadge.label }}</CoreBadge></template>
        </AccountSettingRow>
        <AccountSettingRow label="Activité professionnelle" :reason="kyb ? undefined : 'Seulement si vous louez au nom d’une société ou d’une agence (IFU, RCCM).'">
          <template #value><CoreBadge :tone="kyb?.tone ?? 'neutral'">{{ kyb?.label ?? (profile ? 'Facultative' : profileState === 'error' ? 'Indisponible' : 'Chargement…') }}</CoreBadge></template>
        </AccountSettingRow>
      </AccountSection>
      <AccountSecuritySection delete-reason="Définitif. Vos baux doivent être terminés et votre solde à zéro." />
      <AccountNotificationsSection :block="notifications" email-hint="Loyers reçus, messages, mises à jour de compte" />
      <section class="rounded-card bg-green-50 p-5 sm:px-6">
        <h2 class="m-0 text-[16px] font-bold text-green-900">Ce qui est visible</h2>
        <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Votre nom affiché, votre photo, vos biens publiés et vos avis. Nom légal, raison sociale, IFU et RCCM sont chiffrés : ils ne se réaffichent pas, même ici.</p>
      </section>
    </template>
  </DataColumns>
</template>
