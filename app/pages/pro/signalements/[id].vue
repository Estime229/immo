<script setup lang="ts">
import { ArrowLeft, Flag, MessageCircle, RotateCcw, TriangleAlert, UserRound, Wrench, X } from '@lucide/vue'
import type { ArtisanRequestSummary } from '~/types/artisan'
import type { UpdateSignalPayload } from '~/types/tenant'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { SignalActionKind } from '~/components/pro/SignalActionModal.vue'
import { isActiveSignal, landlordActions, SIGNAL_STATUS_LABEL, type LandlordSignalAction } from '~/utils/signals'

definePageMeta({ layout: 'pro' })

const id = String(useRoute().params.id)
const signalsApi = useSignalsApi()
const messagingApi = useMessagingApi()
const artisanApi = useArtisanRequestsApi()
const { signal, state, error, load, setError } = useSignalDetail(id)

/** Intervention déjà demandée pour ce signalement : on y mène, au lieu d'en proposer une seconde. */
const request = ref<ArtisanRequestSummary | null>(null)
async function loadRequest() {
  try {
    const mine = (await artisanApi.listMine()).filter(r => r.signal_id === id && r.status !== 'cancelled')
    request.value = mine.find(r => !r.public_posting_id) ?? mine[0] ?? null
  } catch {
    // Simple raccourci : sans lui, la page reste entière.
  }
}
onMounted(() => {
  load()
  loadRequest()
  useLandlordSignalementsBadge().markAllSeen()
})

const active = computed(() => !!signal.value && isActiveSignal(signal.value))
/** Tant que rien n'est réparé, on peut encore faire venir quelqu'un. */
const ongoing = computed(() => signal.value?.status === 'open' || signal.value?.status === 'in_review')
const actions = computed(() => (signal.value ? landlordActions(signal.value.status) : []))
const main = computed(() => actions.value[0] ?? null)

const menu = computed<ActionMenuItem[]>(() => {
  const others = actions.value.slice(1)
  return [
    ...(ongoing.value
      ? [
          { key: 'assign', label: signal.value?.assigned_to ? 'Changer l\'intervenant' : 'Noter un intervenant', icon: UserRound },
          { key: 'priority', label: 'Changer la priorité', icon: Flag }
        ]
      : []),
    ...others.filter(a => !a.needsReason).map(a => ({ key: a.to, label: a.label, icon: RotateCcw })),
    ...others.filter(a => a.needsReason).map(a => ({ key: 'dismiss', label: a.label, icon: X, danger: true }))
  ]
})

/* ---- Modifications ---- */
const modalKind = ref<SignalActionKind | ''>('')
const busy = ref(false)
const flash = ref('')
function openModal(kind: SignalActionKind) {
  error.value = ''
  modalKind.value = kind
}
async function save(payload: UpdateSignalPayload) {
  busy.value = true
  error.value = ''
  flash.value = ''
  try {
    await signalsApi.update(id, payload)
    modalKind.value = ''
    flash.value = payload.status ? `Signalement ${SIGNAL_STATUS_LABEL[payload.status].toLowerCase()}. Le locataire est prévenu.` : 'Modification enregistrée.'
    if (payload.status === 'open') flash.value = 'Signalement remis en attente. Le locataire est prévenu.'
  } catch (e) {
    setError(e, 'La modification a échoué. Réessayez.')
  }
  // Aussi après un échec : le locataire a pu annuler entre-temps.
  await load()
  busy.value = false
}
function run(a: LandlordSignalAction) {
  if (a.needsNote) openModal('resolve')
  else save({ status: a.to })
}
function onMenu(key: string) {
  if (key === 'assign' || key === 'priority' || key === 'dismiss') openModal(key)
  else {
    const a = actions.value.find(x => x.to === key)
    if (a) run(a)
  }
}
/** Une fenêtre ouverte sur un statut qui vient de changer n'a plus de sens. */
watch(() => signal.value?.status, () => { modalKind.value = '' })

/* ---- Artisan et messagerie ---- */
const proModal = useProModal()
const artisanPrefill = useArtisanReqPrefill()
/** `POST /artisan-requests` exige un compte vérifié (403 `KYC_REQUIRED`). */
const { canAct, requireVerified } = useVerification()
function callArtisan() {
  const s = signal.value
  if (!s || !requireVerified('demander une intervention')) return
  artisanPrefill.value = {
    unitId: s.unit_id,
    description: `Signalement «\u00a0${s.title}\u00a0» : ${s.description}`.slice(0, 2000),
    signalId: s.id,
    signalStatus: s.status
  }
  proModal.value = 'artisanReq'
}
/** La fenêtre est montée dans le layout : à sa fermeture, le statut et l'intervenant ont pu changer. */
watch(proModal, (now, before) => {
  if (before !== 'artisanReq' || now) return
  load()
  loadRequest()
})
async function writeTenant() {
  if (!signal.value) return
  busy.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(signal.value.unit_id, signal.value.author_id)
    await navigateTo({ path: '/pro/messages', query: { conversation: conv.id } })
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/pro/signalements" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Signalements
    </NuxtLink>

    <DataSkeletonCard v-if="state === 'loading'" :height="280" :lines="1" />

    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce signalement pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="!signal" :icon="TriangleAlert" title="Ce signalement est introuvable" text="Il ne concerne pas un de vos biens, ou le lien est incomplet." />

    <template v-else>
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

      <DataColumns>
        <SignalsSummary :signal="signal" side="landlord">
          <template #actions>
            <div class="flex items-center gap-2">
              <CoreButton v-if="main" class="max-sm:flex-1" :disabled="busy" @click="run(main)">{{ main.label }}</CoreButton>
              <CoreButton tone="secondary" class="inline-flex items-center gap-1.5" :disabled="busy" aria-label="Écrire au locataire" @click="writeTenant"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /><span>Écrire<span class="max-sm:hidden"> au locataire</span></span></CoreButton>
              <CoreActionMenu v-if="active" class="sm:ml-auto" :items="menu" label="Autres actions" @select="onMenu" />
            </div>
            <p v-if="error && !modalKind" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
          </template>
        </SignalsSummary>

        <template #side>
          <!-- Qui intervient : la demande déjà partie, sinon de quoi en faire une. -->
          <section v-if="ongoing || signal.assigned_to || request" class="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <div class="min-w-0 flex-[1_1_220px]">
              <h3 class="m-0 text-[16px] font-bold">Intervenant</h3>
              <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)] [overflow-wrap:anywhere]">{{ signal.assigned_to || (request ? 'Demande envoyée' : 'Personne pour l\'instant') }}</p>
            </div>
            <NuxtLink v-if="request" :to="`/pro/artisans?request=${request.id}`" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700"><Wrench class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Voir l'intervention</NuxtLink>
            <button v-else-if="ongoing" type="button" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-green-700" @click="callArtisan"><CoreLockIcon v-if="!canAct" /><Wrench v-else class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Demander un artisan</button>
          </section>

          <section v-if="signal.resolution_notes" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h3 class="m-0 text-[16px] font-bold">Votre note au locataire</h3>
            <p class="mb-0 mt-1 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ signal.resolution_notes }}</p>
          </section>
        </template>
      </DataColumns>

      <ProSignalActionModal v-if="modalKind" :kind="modalKind" :signal="signal" :busy="busy" :error="error" @close="modalKind = ''" @submit="save" />
    </template>
  </div>
</template>
