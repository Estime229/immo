<script setup lang="ts">
import { FileSignature, FileText, MessageCircle, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { LeaseSummary, RentalRequestSummary, VisitSummary } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { frDate } from '~/utils/dates'
import { LEASE_PHASE_LABEL, leasePhase } from '~/utils/leases'
import { candidateName, candidateVisit, candidatureState, conflictingLease, draftLeaseFor, leaseStartIfAccepted } from '~/utils/rentalRequests'

definePageMeta({ layout: 'pro' })

const route = useRoute()
const id = String(route.params.id)
const rentalApi = useRentalRequestsApi()
const leasesApi = useLeasesApi()
const visitsApi = useVisitsApi()
const messagingApi = useMessagingApi()
const tenantCounts = useProTenantCounts()
const all = ref<RentalRequestSummary[]>([])
const leases = ref<LeaseSummary[]>([])
const visits = ref<VisitSummary[]>([])
const { item: request, state, error, now, load, setError } = useItemDetail(id, async () => {
  const [r, l, v] = await Promise.all([
    rentalApi.fetchMine('landlord'),
    leasesApi.fetchMine().catch(() => [] as LeaseSummary[]),
    visitsApi.fetchMine('landlord').catch(() => [] as VisitSummary[])
  ])
  all.value = r
  leases.value = l
  visits.value = v
  tenantCounts.set('candidatures', r.filter(x => x.status === 'pending').length)
  return r
})
onMounted(load)

const todayIso = computed(() => `${now.value.getFullYear()}-${String(now.value.getMonth() + 1).padStart(2, '0')}-${String(now.value.getDate()).padStart(2, '0')}`)
function day(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long', year: 'numeric' })
}
const name = computed(() => (request.value ? candidateName(request.value) : ''))
const pending = computed(() => request.value?.status === 'pending')
const unitLabel = computed(() => [request.value?.unit?.name ?? 'Logement supprimé', request.value?.unit?.property?.name].filter(Boolean).join(' — '))
const propertyId = computed(() => request.value?.unit?.property_id ?? request.value?.unit?.property?.id ?? null)
const lease = computed(() => (request.value?.status === 'accepted' ? draftLeaseFor(leases.value, request.value.unit_id, request.value.tenant_id) : null))
const phase = computed(() => (lease.value ? leasePhase(lease.value) : null))
const status = computed(() => (request.value ? candidatureState(request.value.status, 'landlord', phase.value) : { text: '', tone: 'neutral' as const }))
/** Bail qui empêche de retenir ce candidat : l'API en créerait un second sur la même période (#67). */
const conflict = computed(() => (pending.value && request.value ? conflictingLease(leases.value, request.value.unit_id, leaseStartIfAccepted(request.value, todayIso.value).date) : null))
const visitInfo = computed(() => (request.value ? candidateVisit(visits.value, request.value) : null))

const facts = computed(() => {
  const r = request.value
  if (!r) return []
  const score = Number(r.tenant?.profile?.reputation_score ?? 0)
  const out = [
    { label: 'Identité', value: r.tenant?.is_verified ? 'Vérifiée' : 'Non vérifiée' },
    { label: 'Visite du logement', value: visitInfo.value?.text ?? '' },
    { label: 'Emménagement souhaité', value: r.desired_move_in_at ? day(r.desired_move_in_at) : 'Dès que possible' },
    { label: 'Candidature envoyée', value: `Le ${day(r.created_at)}` },
    { label: 'Note sur Ekaaro', value: score > 0 ? `${score.toFixed(1).replace('.', ',')} sur 5` : 'Pas encore de note' }
  ]
  // Coordonnées réservées au candidat retenu. L'API les envoie malgré tout : c'est à elle de les retirer pour une vraie protection.
  if (r.status === 'accepted' && r.tenant?.phone_number) out.push({ label: 'Téléphone', value: r.tenant.phone_number })
  if (r.status === 'accepted' && r.tenant?.email) out.push({ label: 'E-mail', value: r.tenant.email })
  return out
})
const others = computed(() => all.value.filter(r => r.unit_id === request.value?.unit_id && r.status === 'pending' && r.id !== id))

const menu = computed<ActionMenuItem[]>(() => (pending.value ? [{ key: 'reject', label: 'Refuser la candidature', icon: X, danger: true }] : []))
const asking = ref<'accept' | 'reject' | null>(null)
function ask(kind: 'accept' | 'reject') {
  error.value = ''
  asking.value = kind
}
const busy = ref(false)
const flash = ref('')
async function accept() {
  const r = request.value
  if (!r) return
  busy.value = true
  error.value = ''
  try {
    await rentalApi.accept(r.id)
    // L'API ne renvoie pas l'id du bail préparé : on le retrouve parmi les baux.
    await load()
    asking.value = null
    if (lease.value) await navigateTo(`/pro/baux/${lease.value.id}`)
    else flash.value = `${name.value} est retenu : le bail à relire est dans vos baux.`
  } catch (e) {
    if (e instanceof ApiRequestError && e.status === 409) error.value = 'Ce logement vient d\'être attribué : rechargez la page.'
    else setError(e, 'La candidature n\'a pas pu être retenue.')
  } finally {
    busy.value = false
  }
}
/** Le message de refus est mémorisé une fois parti : un nouvel essai ne le renvoie pas en double. */
const messageSent = ref(false)
async function reject(message: string) {
  const r = request.value
  if (!r) return
  busy.value = true
  error.value = ''
  try {
    if (r.conversation_id && !messageSent.value) {
      await messagingApi.sendMessage(r.conversation_id, message)
      messageSent.value = true
    }
    await rentalApi.reject(r.id)
    asking.value = null
    flash.value = r.conversation_id ? 'Candidature refusée : votre message est envoyé.' : 'Candidature refusée.'
    await load()
  } catch (e) {
    setError(e, 'La candidature n\'a pas pu être refusée.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <DataItemPage back-to="/pro/candidatures" back-label="Candidatures" :state="state" :icon="FileText" what="cette candidature" missing-title="Cette candidature est introuvable" missing-text="Elle ne concerne pas un de vos logements, ou le lien est incomplet." :flash="flash" @retry="load">
    <template v-if="request">
      <DataItemHead :title="name" :subtitle="unitLabel" :subtitle-to="request.unit && propertyId ? `/pro/biens/fiche?id=${propertyId}` : null" :error="asking ? '' : error">
        <template #lead><CoreAvatar :name="name" :avatar-url="request.tenant?.avatar_url" :size="46" /></template>
        <template #badges>
          <CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge>
          <CoreBadge v-if="request.tenant?.profile?.trust_badge" tone="ok">Badge de confiance</CoreBadge>
        </template>
        <p v-if="request.message" class="mb-0 mt-5 whitespace-pre-line rounded-md bg-[var(--surface-page)] p-3.5 text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ request.message }}</p>
        <p v-if="conflict" class="mb-0 mt-4 rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-[14px] leading-[1.55] text-warn-fg-deep">Un bail existe déjà sur ce logement ({{ LEASE_PHASE_LABEL[leasePhase(conflict)].toLowerCase() }}) : vous ne pouvez pas retenir ce candidat pour cette date. <NuxtLink :to="`/pro/baux/${conflict.id}`" class="font-bold underline">Voir ce bail</NuxtLink></p>
        <p v-if="phase === 'draft'" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">Le bail est prêt : relisez-le, puis envoyez-le à {{ name }} pour signature.</p>
        <template v-if="pending || lease || request.conversation_id" #actions>
          <CoreButton v-if="pending" class="max-sm:flex-1" :disabled="busy || !!conflict || !request.unit" @click="ask('accept')">Retenir ce candidat</CoreButton>
          <CoreButton v-else-if="lease" class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" @click="navigateTo(`/pro/baux/${lease.id}`)"><FileSignature class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />{{ phase === 'draft' ? 'Relire et envoyer le bail' : 'Voir le bail' }}</CoreButton>
          <CoreButton v-if="request.conversation_id" tone="secondary" class="inline-flex items-center gap-1.5" aria-label="Écrire au candidat" @click="navigateTo(`/pro/messages?conversation=${request.conversation_id}`)"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire</CoreButton>
          <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="ask('reject')" />
        </template>
      </DataItemHead>

      <ProCandidatureAcceptModal v-if="asking === 'accept'" :request="request" :name="name" :others="others.length" :today-iso="todayIso" :busy="busy" :error="error" @close="asking = null; error = ''" @confirm="accept" />
      <ProCandidatureRejectModal v-if="asking === 'reject'" :name="name" :first-name="request.tenant?.first_name" :unit-name="request.unit?.name" :has-conversation="!!request.conversation_id" :sent="messageSent" :busy="busy" :error="error" @close="asking = null; error = ''" @confirm="reject" />
    </template>
    <template v-if="request" #side>
      <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 mb-3.5 text-[18px] font-bold">Le candidat</h2>
        <DataFacts :items="facts" />
        <p v-if="pending" class="mb-0 mt-4 text-[14px] text-[var(--text-muted)]">Son téléphone et son e-mail s'affichent quand vous le retenez.</p>
      </section>

      <section v-if="others.length" class="rounded-card bg-white p-4.5 pb-1 shadow-soft sm:p-5.5 sm:pb-1.5">
        <h2 class="m-0 text-[18px] font-bold">{{ pending ? 'Autres candidats pour ce logement' : 'Candidats en attente pour ce logement' }}</h2>
        <ul class="m-0 list-none p-0">
          <DataListRow v-for="r in others" :key="r.id" :to="`/pro/candidatures/${r.id}`" :title="candidateName(r)" :subtitle="`Candidature du ${day(r.created_at)}`">
            <template #lead><CoreAvatar :name="candidateName(r)" :avatar-url="r.tenant?.avatar_url" :size="40" /></template>
            <DataRowState :text="candidateVisit(visits, r).text" />
          </DataListRow>
        </ul>
      </section>
    </template>
  </DataItemPage>
</template>
