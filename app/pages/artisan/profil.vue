<script setup lang="ts">
import { ImagePlus, Loader, Star, Trash2 } from '@lucide/vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { NOT_SET, VERIFICATION_ACTION } from '~/utils/accountSettings'
import { VERIFICATION_STAGE_BADGE, verificationLink } from '~/utils/kycStatus'

/** Profil artisan en lignes, comme les deux autres espaces : chaque modification s'ouvre dans une fenêtre. */
definePageMeta({ layout: 'artisan' })

const profileApi = useArtisanProfileApi()
const artisan = useArtisanProfile()
const profile = artisan.profile
const route = useRoute()
const router = useRouter()

onMounted(() => {
  artisan.ensureLoaded()
  artisan.ensureTrades()
})

/* ---- Onglets (?tab=portfolio) ---- */
const TAB_OPTIONS = [
  { value: 'infos', label: 'Informations' },
  { value: 'portfolio', label: 'Portfolio' }
]
const tab = computed(() => (route.query.tab === 'portfolio' ? 'portfolio' : 'infos'))
function pickTab(value: string) {
  router.replace({ query: { ...route.query, tab: value === 'portfolio' ? 'portfolio' : undefined } })
}

/* ---- Mon activité ---- */
const tradeName = computed(() => {
  const id = profile.value?.trade_reference_id
  if (!id) return ''
  return artisan.trades.value.find(t => t.id === id)?.labels.fr ?? 'Renseigné'
})
const years = computed(() => {
  const n = profile.value?.years_experience
  return n ? `${n} an${n > 1 ? 's' : ''}` : NOT_SET
})
const editing = ref(false)
const saved = ref('')
function onSaved(hadTrade: boolean) {
  editing.value = false
  saved.value = hadTrade ? 'Activité enregistrée.' : 'Activité enregistrée : vous pouvez maintenant voir les postes ouverts de votre métier.'
}

const verification = useVerification()
onMounted(() => { void verification.refreshSubmitted() })
const kycBadge = computed(() => VERIFICATION_STAGE_BADGE[verification.stage.value])

/* ---- Portfolio ---- */
const uploading = ref(false)
const portfolioError = ref('')
const portfolioNotice = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
async function onFileSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  portfolioError.value = ''
  portfolioNotice.value = ''
  try {
    const uploaded = await profileApi.uploadFile(file)
    await profileApi.addPortfolioMedia(uploaded.url)
    await artisan.refresh()
    portfolioNotice.value = 'Photo ajoutée à votre portfolio.'
  } catch (err) {
    portfolioError.value = err instanceof ApiRequestError ? errorText(err.mapped, "L'ajout a échoué.") : "L'ajout a échoué."
  } finally {
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

const { request, busy, error: confirmError, ask, close: closeAsk, confirm } = useConfirmAction()
function askRemove(mediaId: string) {
  portfolioError.value = ''
  portfolioNotice.value = ''
  ask({
    title: 'Retirer cette photo ?',
    text: 'Elle sera supprimée de votre portfolio.',
    confirm: 'Retirer',
    fallback: 'La suppression a échoué.',
    run: async () => {
      await profileApi.removePortfolioMedia(mediaId)
      await artisan.refresh()
      portfolioNotice.value = 'Photo retirée de votre portfolio.'
    }
  })
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div class="mb-4.5">
      <FormsSegmentedControl :options="TAB_OPTIONS" :model-value="tab" size="sm" @update:model-value="pickTab" />
    </div>

    <div v-if="artisan.state.value === 'idle' || artisan.state.value === 'loading'" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="120" :lines="0" />
      <DataSkeletonCard :height="260" :lines="0" />
    </div>
    <FeedbackAlertBanner v-else-if="artisan.state.value === 'error'" tone="danger">
      Impossible de charger votre profil pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="artisan.load">Réessayer</button>
    </FeedbackAlertBanner>

    <DataColumns v-else-if="tab === 'infos'">
      <AccountPhoto :subtitle="tradeName || 'Artisan'">
        <p class="mb-0 mt-0.5 flex flex-wrap items-center gap-1 text-[14px] text-[var(--text-muted)]">
          <template v-if="profile?.reputation_score != null">
            <Star class="h-3.5 w-3.5 fill-current text-clay-500" :stroke-width="1.9" aria-hidden="true" />
            <span class="font-mono">{{ profile.reputation_score.toFixed(1).replace('.', ',') }}</span> ({{ profile.review_count }} avis)
          </template>
          <template v-else>Aucun avis pour l'instant</template>
        </p>
      </AccountPhoto>

      <section class="rounded-card bg-white px-5 pb-1 pt-5 shadow-soft sm:px-6">
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">Mon activité</h2>
          <CoreButton size="sm" :tone="tradeName ? 'secondary' : 'primary'" @click="editing = true; saved = ''">{{ tradeName ? 'Modifier' : 'Choisir mon métier' }}</CoreButton>
        </div>
        <p v-if="saved" class="mb-1 mt-3 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">
          {{ saved }} <NuxtLink to="/artisan/missions?tab=ouvertes" class="font-bold underline">Voir les postes ouverts</NuxtLink>
        </p>
        <AccountSettingRow label="Métier" :value="tradeName || NOT_SET" reason="Il décide des demandes que vous recevez." />
        <AccountSettingRow label="Expérience" :value="years" />
        <AccountSettingRow label="Présentation" :value="profile?.bio || NOT_SET" :reason="profile?.bio ? undefined : 'Sans présentation, les propriétaires ne vous voient pas dans la liste des artisans.'" />
      </section>
      <ArtisanActivityModal v-if="editing" @close="editing = false" @saved="onSaved" />

      <template #side>
        <AccountSection name="infos" title="Informations">
          <AccountIdentityRows name-reason="Le nom que voient les propriétaires." email-reason="Sert à vous connecter et à recevoir nos messages." />
          <AccountSettingRow label="Vérification d'identité" :action="VERIFICATION_ACTION[verification.stage.value]" :to="verificationLink('/artisan/profil')">
            <template #value><CoreBadge :tone="kycBadge.tone">{{ kycBadge.label }}</CoreBadge></template>
          </AccountSettingRow>
        </AccountSection>
      </template>
    </DataColumns>

    <section v-else class="rounded-card bg-white p-5.5 shadow-soft">
      <h2 class="m-0 text-[16px] font-bold">Portfolio</h2>
      <p class="mb-4 mt-1 text-[14px] text-[var(--text-muted)]">Photos de vos réalisations, rattachées à votre profil d'artisan.</p>
      <p v-if="portfolioNotice" class="mb-3.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ portfolioNotice }}</p>
      <p v-if="portfolioError" class="mb-3.5 mt-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ portfolioError }}</p>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-6">
        <div v-for="p in profile?.portfolio ?? []" :key="p.id ?? p.url" class="relative aspect-[4/3] overflow-hidden rounded-lg bg-sand-200 bg-cover bg-center" :style="{ backgroundImage: `url(${p.url})` }">
          <button v-if="p.id" type="button" class="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-pill bg-black/60 text-white hover:bg-black/75" aria-label="Retirer cette photo" @click="askRemove(p.id)">
            <Trash2 class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
          </button>
        </div>
        <label class="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-dashed border-[var(--border-default)] bg-white text-[var(--text-muted)] hover:bg-sand-50" :class="{ 'pointer-events-none opacity-60': uploading }">
          <Loader v-if="uploading" class="h-5 w-5 animate-spin" :stroke-width="1.9" aria-hidden="true" />
          <ImagePlus v-else class="h-5 w-5 text-green-700" :stroke-width="1.9" aria-hidden="true" />
          <span class="text-[14px] font-bold">{{ uploading ? 'Envoi…' : 'Ajouter une photo' }}</span>
          <input ref="fileInput" type="file" accept="image/*" class="hidden" :disabled="uploading" @change="onFileSelected">
        </label>
      </div>
    </section>

    <CoreConfirmModal v-if="request" :title="request.title" :text="request.text" :confirm="request.confirm" :busy="busy" :error="confirmError" @close="closeAsk" @confirm="confirm" />
  </div>
</template>
