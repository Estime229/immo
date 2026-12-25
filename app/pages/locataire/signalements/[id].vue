<script setup lang="ts">
import { ArrowLeft, Camera, MessageCircle, TriangleAlert, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import { validateAttachment } from '~/utils/messaging'
import { canAddAttachments, canTenantCancel, isActiveSignal, TENANT_STEPS, tenantStep } from '~/utils/signals'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const id = String(useRoute().params.id)
const signalsApi = useSignalsApi()
const messagingApi = useMessagingApi()
const { signal, state, error, load, setError } = useSignalDetail(id)
onMounted(() => {
  load()
  useLandlordSignalementsBadge().markAllSeen()
})

const flash = ref('')
const busy = ref(false)
const step = computed(() => (signal.value ? tenantStep(signal.value.status) : 0))

/* ---- Ajouter une photo : dépôt POST /files, puis POST /signals/:id/attachments ---- */
const uploading = ref(false)
async function addPhoto(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = validateAttachment(file) ?? (file.type.startsWith('image/') ? '' : 'Ajoutez une photo (JPG, PNG…).')
  if (error.value) return
  uploading.value = true
  try {
    const uploaded = await signalsApi.uploadFile(file)
    await signalsApi.addAttachments(id, [uploaded.url])
    await load()
    flash.value = 'Photo ajoutée.'
  } catch (err) {
    setError(err, 'La photo n\'a pas pu être ajoutée.')
  } finally {
    uploading.value = false
  }
}

/* ---- Annuler : seul statut que l'auteur peut poser, et seulement tant que c'est « ouvert » ---- */
const menu = computed<ActionMenuItem[]>(() => (signal.value && canTenantCancel(signal.value) ? [{ key: 'cancel', label: 'Annuler le signalement', icon: X, danger: true }] : []))
const confirmCancel = ref(false)
/** Sur téléphone, la question s'ouvre sous la barre d'onglets : on l'amène à l'écran. */
async function askCancel() {
  confirmCancel.value = true
  await nextTick()
  document.getElementById('confirm-cancel')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
async function cancelSignal() {
  busy.value = true
  error.value = ''
  try {
    await signalsApi.update(id, { status: 'cancelled' })
    flash.value = 'Signalement annulé.'
  } catch (e) {
    setError(e, 'Le signalement n\'a pas pu être annulé.')
  }
  // Aussi après un échec : le propriétaire l'a peut-être pris en charge entre-temps.
  await load()
  confirmCancel.value = false
  busy.value = false
}

/* ---- Écrire au propriétaire (réutilise la conversation du logement s'il y en a une) ---- */
async function writeLandlord() {
  if (!signal.value) return
  busy.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(signal.value.unit_id, signal.value.landlord_id)
    await navigateTo({ path: '/locataire/messages', query: { conversation: conv.id } })
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/locataire/signalements" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Signalements
    </NuxtLink>

    <DataSkeletonCard v-if="state === 'loading'" :height="280" :lines="1" />

    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce signalement pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <FeedbackEmptyState v-else-if="!signal" :icon="TriangleAlert" title="Ce signalement est introuvable" description="Il ne fait pas partie de vos signalements, ou le lien est incomplet." />

    <template v-else>
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

      <DataColumns>
        <SignalsSummary :signal="signal" side="tenant">
          <template v-if="step" #steps>
            <DataSteps class="mt-5" :steps="TENANT_STEPS" :current="step" />
          </template>

          <template v-if="canAddAttachments(signal)" #photos>
            <label class="grid h-[88px] w-[88px] flex-none cursor-pointer place-items-center rounded-md border border-dashed border-[var(--border-default)] text-center text-[13px] font-bold leading-tight text-green-700 focus-within:border-green-600 sm:h-[104px] sm:w-[104px]" :class="uploading ? 'pointer-events-none opacity-60' : ''">
              <span class="flex flex-col items-center gap-1.5"><Camera class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" />{{ uploading ? 'Envoi…' : 'Ajouter une photo' }}</span>
              <input type="file" accept="image/*" class="sr-only" :disabled="uploading" @change="addPhoto">
            </label>
          </template>

          <template v-if="isActiveSignal(signal) || error" #actions>
            <div v-if="isActiveSignal(signal)" class="flex items-center gap-2">
              <CoreButton tone="secondary" class="inline-flex items-center gap-1.5" :disabled="busy" @click="writeLandlord"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire au propriétaire</CoreButton>
              <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="askCancel" />
            </div>
            <CoreInlineConfirm
              v-if="confirmCancel"
              id="confirm-cancel"
              class="mt-3"
              tone="danger"
              message="Annuler ce signalement ? Votre propriétaire ne pourra plus le prendre en charge."
              confirm-label="Annuler le signalement"
              cancel-label="Garder"
              :loading="busy"
              @confirm="cancelSignal"
              @cancel="confirmCancel = false"
            />
            <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
          </template>
        </SignalsSummary>

        <template #side>
          <section v-if="signal.resolution_notes || signal.status === 'resolved'" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h3 class="m-0 text-[16px] font-bold">{{ signal.status === 'resolved' ? 'Résolu selon le propriétaire' : 'Note du propriétaire' }}<template v-if="signal.status === 'resolved' && signal.resolved_at">, le {{ frDate(signal.resolved_at, { day: 'numeric', month: 'long' }) }}</template></h3>
            <p v-if="signal.resolution_notes" class="mb-0 mt-1 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ signal.resolution_notes }}</p>
            <p v-if="signal.status === 'resolved'" class="mb-0 mt-1.5 text-[14px] text-[var(--text-muted)]">Le problème persiste ? Écrivez-lui : il peut rouvrir le signalement.</p>
          </section>
        </template>
      </DataColumns>
    </template>
  </div>
</template>
