<script setup lang="ts">
import { CalendarClock, ExternalLink, MessageCircle, Star, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { MyReview } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { frDayTime } from '~/utils/dates'
import { visitBucket, visitDate, visitExpired, visitMoved, visitState } from '~/utils/visits'

definePageMeta({ layout: 'locataire' })

const id = String(useRoute().params.id)
const visitsApi = useVisitsApi()
const messagingApi = useMessagingApi()
const { item: visit, state, error, now, load, setError } = useItemDetail(id, () => visitsApi.fetchMine('tenant'))
onMounted(load)

const bucket = computed(() => (visit.value ? visitBucket(visit.value, now.value) : null))
const pending = computed(() => bucket.value === 'todo' || bucket.value === 'upcoming')
/** Visite faite, ou confirmée et passée : la suite, c'est la candidature. */
const visited = computed(() => visit.value?.status === 'completed' || bucket.value === 'to_close')
const status = computed(() => (visit.value ? visitState(visit.value, 'tenant', now.value) : { text: '', tone: 'neutral' as const }))
const unitLabel = computed(() => visit.value?.unit?.name ?? 'Logement retiré de la plateforme')
const listing = computed(() => {
  const v = visit.value
  const pid = v?.unit?.property_id ?? v?.property_id
  return v?.unit && pid ? `/biens/${pid}?unit=${v.unit_id}` : null
})
const hint = computed(() => {
  const v = visit.value
  if (!v) return ''
  if (visitExpired(v, now.value)) return 'Le propriétaire n\'a pas répondu avant la date. Vous pouvez redemander une visite depuis l\'annonce.'
  if (bucket.value === 'todo') return 'Le propriétaire doit confirmer cet horaire. Vous serez prévenu de sa réponse.'
  if (v.status === 'rejected') return v.rejection_reason ? `Son motif : ${v.rejection_reason}` : 'Le propriétaire n\'a pas précisé de motif.'
  if (visited.value) return 'Le logement vous plaît ? Envoyez votre candidature au propriétaire.'
  return ''
})
const menu = computed<ActionMenuItem[]>(() => (pending.value
  ? [...(listing.value ? [{ key: 'listing', label: 'Voir l\'annonce', icon: ExternalLink, to: listing.value }] : []), { key: 'cancel', label: 'Annuler la visite', icon: X, danger: true }]
  : []))

/* ---- Avis : une fois la visite notée « réalisée » par le propriétaire, un seul par visite ---- */
const reviewsApi = useReviewsApi()
const reviewing = ref(false)
/** `undefined` : pas encore lu, ou illisible. Le bouton attend de savoir. */
const review = ref<MyReview | null | undefined>(undefined)
const canReview = computed(() => visit.value?.status === 'completed' && review.value === null)
watch(() => visit.value?.status, async s => {
  if (s !== 'completed' || review.value !== undefined) return
  try {
    review.value = (await reviewsApi.fetchMine()).find(r => r.visit_id === id) ?? null
  } catch {
    review.value = undefined
  }
}, { immediate: true })
function onReviewed(r: MyReview) {
  review.value = r
  reviewing.value = false
  flash.value = 'Merci, votre avis est publié sur l\'annonce.'
}

const flash = ref('')
const cancelling = ref(false)
const busy = ref(false)
async function cancel() {
  busy.value = true
  error.value = ''
  try {
    await visitsApi.cancel(id)
    await load()
    cancelling.value = false
    flash.value = 'Visite annulée : le propriétaire est prévenu.'
  } catch (e) {
    // Une erreur serveur peut cacher une annulation enregistrée : on relit avant de conclure.
    await load()
    if (visit.value?.status === 'cancelled') {
      cancelling.value = false
      flash.value = 'Visite annulée.'
    } else if (e instanceof ApiRequestError && e.status && e.status < 500) setError(e, 'La visite n\'a pas pu être annulée.')
    else error.value = 'Le serveur n\'a pas confirmé l\'annulation. Réessayez dans un instant.'
  } finally {
    busy.value = false
  }
}
const contacting = ref(false)
async function write() {
  const v = visit.value
  if (!v?.landlord_id) return
  contacting.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(v.unit_id, v.landlord_id)
    await navigateTo(`/locataire/messages?conversation=${conv.id}`)
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    contacting.value = false
  }
}
</script>

<template>
  <DataItemPage back-to="/locataire/visites" back-label="Mes visites" :state="state" :icon="CalendarClock" what="cette visite" missing-title="Cette visite est introuvable" missing-text="Le lien est incomplet, ou la visite a été faite avec un autre compte." :flash="flash" @retry="load">
    <DataItemHead v-if="visit" :title="unitLabel" :subtitle="visit.unit?.property?.name" :subtitle-to="canReview ? listing : null" :text="frDayTime(visitDate(visit))" :hint="hint" :error="cancelling ? '' : error">
      <template #lead><DataDateTile :date="visitDate(visit)" :muted="!pending" /></template>
      <template #badges><CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge></template>
      <p v-if="visitMoved(visit)" class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Le propriétaire a changé l'horaire. Vous aviez demandé : {{ frDayTime(visit.requested_at) }}.</p>
      <p v-if="visit.note" class="mb-0 mt-4 whitespace-pre-line rounded-md bg-[var(--surface-page)] p-3.5 text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">Votre message : «&nbsp;{{ visit.note }}&nbsp;»</p>
      <template v-if="pending || listing || canReview" #actions>
        <CoreButton v-if="visited && listing" class="max-sm:flex-1" @click="navigateTo(`${listing}&candidature=1`)">Candidater</CoreButton>
        <CoreButton v-if="pending && visit.landlord_id" tone="secondary" class="inline-flex items-center gap-1.5" :disabled="contacting" @click="write"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire au propriétaire</CoreButton>
        <CoreButton v-if="canReview" tone="secondary" class="max-sm:flex-1" @click="reviewing = true; flash = ''">Donner mon avis</CoreButton>
        <CoreButton v-else-if="!pending && listing" tone="secondary" @click="navigateTo(listing)">Voir l'annonce</CoreButton>
        <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="cancelling = true; error = ''; flash = ''" />
      </template>
    </DataItemHead>
    <section v-if="visit && review" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
      <h2 class="m-0 flex items-center gap-2 text-[18px] font-bold">Votre avis<span class="inline-flex items-center gap-1 rounded-pill bg-sand-100 px-2.5 py-1 font-mono text-[14px]" :aria-label="`${review.rating} sur 5`"><Star class="h-3.5 w-3.5 fill-current text-clay-500" :stroke-width="1.6" aria-hidden="true" />{{ review.rating }}</span></h2>
      <p class="mb-0 mt-2 whitespace-pre-line text-[15px] leading-[1.6] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ review.comment || 'Sans commentaire.' }}</p>
    </section>
    <TenantReviewModal v-if="reviewing && visit" :visit-id="visit.id" :unit-name="unitLabel" @close="reviewing = false" @sent="onReviewed" />
    <CoreConfirmModal v-if="cancelling" title="Annuler la visite" text="Le propriétaire en est prévenu. Vous pourrez en redemander une depuis l'annonce." confirm="Annuler la visite" :busy="busy" :error="error" @close="cancelling = false; error = ''" @confirm="cancel" />
  </DataItemPage>
</template>
