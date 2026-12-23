<script setup lang="ts">
import { Megaphone, MessageCircle } from '@lucide/vue'
import type { HousingRequestResponse } from '~/types/tenant'
import { frDate } from '~/utils/dates'
import { budgetFit, requestState, requestTitle } from '~/utils/housingRequest'

definePageMeta({ layout: 'locataire' })

const id = String(useRoute().params.id)
const housingRequestsApi = useHousingRequestsApi()
const { item: request, state, error, load, setError } = useItemDetail(id, () => housingRequestsApi.fetchMine())
/** Logements proposés, avec leur propriétaire (joints par l'API). */
const responses = ref<HousingRequestResponse[]>([])
const responsesState = ref<'loading' | 'error' | 'success'>('loading')
async function loadResponses() {
  responsesState.value = 'loading'
  try {
    responses.value = await housingRequestsApi.fetchResponses(id)
    responsesState.value = 'success'
  } catch {
    responsesState.value = 'error'
  }
}
onMounted(() => {
  load()
  loadResponses()
})

function day(iso: string) {
  return frDate(iso, { day: 'numeric', month: 'long', year: 'numeric' })
}
const open = computed(() => request.value?.status === 'open')
const status = computed(() => (request.value ? requestState(request.value) : { text: '', tone: 'neutral' as const }))
const dates = computed(() => (request.value ? `Publiée le ${day(request.value.created_at)}${request.value.closed_at ? `, fermée le ${day(request.value.closed_at)}` : ''}` : ''))
const tooVague = computed(() => open.value && (!request.value?.city_id || !request.value.desired_billing_frequency))
function owner(r: HousingRequestResponse) {
  const l = r.landlord
  return (l ? `${l.first_name ?? ''} ${l.last_name ? `${l.last_name[0]}.` : ''}`.trim() : '') || 'un propriétaire'
}
function fitLabel(r: HousingRequestResponse) {
  const fit = r.unit && request.value ? budgetFit(Number(r.unit.price), request.value) : null
  return fit === 'in' ? 'Dans votre budget' : fit === 'above' ? 'Au-dessus de votre budget' : fit === 'below' ? 'Sous votre budget' : ''
}

const flash = ref('')
const closing = ref(false)
const busy = ref(false)
async function close() {
  busy.value = true
  error.value = ''
  try {
    await housingRequestsApi.close(id)
    closing.value = false
    flash.value = 'Demande fermée : les propriétaires ne la voient plus.'
    await load()
  } catch (e) {
    setError(e, 'La demande n\'a pas pu être fermée.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <DataItemPage back-to="/locataire/demandes" back-label="Mes demandes" :state="state" :icon="Megaphone" what="cette demande" missing-title="Cette demande est introuvable" missing-text="Le lien est incomplet, ou elle a été publiée avec un autre compte." :flash="flash" @retry="load">
    <template v-if="request">
      <DataItemHead :title="requestTitle(request, 'Votre demande')" :subtitle="dates" :error="closing ? '' : error">
        <template #lead><DataIconTile :icon="Megaphone" :muted="!open" /></template>
        <template #badges><CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge></template>
        <p class="mb-0 mt-5 whitespace-pre-line text-[16px] leading-[1.6] [overflow-wrap:anywhere]">{{ request.description }}</p>
        <p v-if="tooVague" class="mb-0 mt-4 rounded-md bg-warn-bg px-3.5 py-2.5 text-[14px] leading-[1.55] text-warn-fg-deep">Sans ville ni choix entre séjour et location, peu de propriétaires voient votre demande. Pour la préciser, fermez-la et publiez-en une nouvelle.</p>
        <template v-if="open" #actions>
          <CoreButton tone="secondary" @click="closing = true; error = ''">J'ai trouvé, fermer la demande</CoreButton>
        </template>
      </DataItemHead>

      <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 text-[18px] font-bold">Logements proposés</h2>
        <DataSkeletonCard v-if="responsesState === 'loading'" class="mt-3.5" :height="80" :lines="0" />
        <p v-else-if="responsesState === 'error'" class="mb-0 mt-2.5 text-[15px] text-danger-fg">Impossible de charger les propositions. <button type="button" class="font-bold underline" @click="loadResponses">Réessayer</button></p>
        <p v-else-if="!responses.length" class="mb-0 mt-2.5 text-[15px] text-[var(--text-muted)]">{{ open ? 'Rien pour l\'instant. Vous serez prévenu dès qu\'un propriétaire vous propose un logement.' : 'Aucun logement n\'a été proposé.' }}</p>
        <div v-for="r in responses" :key="r.id" class="border-b border-sand-200 py-4 last:border-b-0 last:pb-0">
          <div class="flex items-baseline justify-between gap-3">
            <h3 class="m-0 min-w-0 text-[16px] font-bold [overflow-wrap:anywhere]">{{ r.unit?.name ?? 'Logement proposé' }}</h3>
            <span v-if="r.unit" class="flex-none text-[16px] font-bold">{{ formatFcfa(Number(r.unit.price)) }}</span>
          </div>
          <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">Par {{ owner(r) }}, le {{ day(r.created_at) }}</p>
          <p v-if="fitLabel(r) || r.unit?.unit_status === 'occupied'" class="mb-0 mt-2 flex flex-wrap gap-2">
            <CoreBadge v-if="fitLabel(r)" :tone="fitLabel(r) === 'Dans votre budget' ? 'ok' : 'neutral'">{{ fitLabel(r) }}</CoreBadge>
            <CoreBadge v-if="r.unit?.unit_status === 'occupied'" tone="warn">Occupé en ce moment</CoreBadge>
          </p>
          <p v-if="r.message" class="mb-0 mt-2.5 whitespace-pre-line text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">«&nbsp;{{ r.message }}&nbsp;»</p>
          <div class="mt-3.5 flex flex-wrap items-center gap-2">
            <CoreButton size="sm" class="inline-flex items-center gap-1.5" @click="navigateTo(`/locataire/messages?conversation=${r.conversation_id}`)"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Répondre</CoreButton>
            <CoreButton v-if="r.unit?.property_id" size="sm" tone="secondary" @click="navigateTo(`/biens/${r.unit.property_id}?unit=${r.unit_id}`)">Voir le logement</CoreButton>
          </div>
        </div>
      </section>

      <CoreConfirmModal v-if="closing" title="Fermer cette demande" text="Les propriétaires ne la verront plus, et elle ne pourra pas être rouverte. Vos conversations restent dans vos messages." confirm="Fermer la demande" :busy="busy" :error="error" @close="closing = false; error = ''" @confirm="close" />
    </template>
    <template v-if="request" #side>
      <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 mb-3.5 text-[18px] font-bold">Votre recherche</h2>
        <DemandeCriteria :request="request" />
      </section>
    </template>
  </DataItemPage>
</template>
