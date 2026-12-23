<script setup lang="ts">
import { ExternalLink, FileText, MessageCircle, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { LeaseSummary } from '~/types/tenant'
import { frDate } from '~/utils/dates'
import { LEASE_STEPS, leasePhase, leaseStepIndex } from '~/utils/leases'
import { candidatureState, draftLeaseFor } from '~/utils/rentalRequests'
import { leaseEntryLink, leaseSignLink } from '~/utils/tenantLinks'

definePageMeta({ layout: 'locataire' })

const id = String(useRoute().params.id)
const rentalApi = useRentalRequestsApi()
const leasesApi = useLeasesApi()
const leases = ref<LeaseSummary[]>([])
/** Baux introuvables : le suivi « où en est le bail » n'est pas affiché plutôt qu'inventé. */
const leasesFailed = ref(false)
const { item: request, state, error, load, setError } = useItemDetail(id, async () => {
  const [r, l] = await Promise.all([rentalApi.fetchMine('tenant'), leasesApi.fetchMine().catch(() => null)])
  leases.value = l ?? []
  leasesFailed.value = !l
  return r
})
onMounted(() => {
  load()
  useCandidaturesBadge().markAllSeen()
})

function day(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long', year: 'numeric' })
}
const title = computed(() => [request.value?.unit?.name ?? 'Logement supprimé', request.value?.unit?.property?.name].filter(Boolean).join(' — '))
const accepted = computed(() => request.value?.status === 'accepted')
const pending = computed(() => request.value?.status === 'pending')
const lease = computed(() => (accepted.value && request.value ? draftLeaseFor(leases.value, request.value.unit_id, request.value.tenant_id) : null))
const phase = computed(() => (lease.value ? leasePhase(lease.value) : null))
const status = computed(() => (request.value ? candidatureState(request.value.status, 'tenant', phase.value) : { text: '', tone: 'neutral' as const }))
const PREPARATION_STEPS = LEASE_STEPS.slice(0, 4)

const situation = computed<{ text: string; hint: string }>(() => {
  const r = request.value
  if (!r) return { text: '', hint: '' }
  const on = r.responded_at ? ` le ${day(r.responded_at)}` : ''
  if (r.status === 'pending') return { text: 'Le propriétaire n\'a pas encore répondu.', hint: 'Vous serez prévenu de sa réponse.' }
  if (r.status === 'withdrawn') return { text: `Vous avez retiré cette candidature${on}.`, hint: '' }
  if (r.status === 'rejected') return { text: `Non retenue${on}.`, hint: 'Le propriétaire a choisi un autre candidat ou décliné.' }
  if (leasesFailed.value) return { text: `Vous êtes retenu${on}.`, hint: 'L\'état de votre bail n\'a pas pu être chargé : ouvrez « Ma location » pour le voir.' }
  switch (phase.value) {
    case 'awaiting_tenant': return { text: 'Votre bail est prêt.', hint: 'Lisez-le, puis signez-le.' }
    case 'awaiting_entry': return { text: 'Bail signé.', hint: 'Il reste à payer la caution et l\'avance pour l\'activer.' }
    case 'active': case 'notice': return { text: 'Votre bail est actif.', hint: '' }
    default: return { text: `Vous êtes retenu${on}.`, hint: 'Le propriétaire prépare le bail. Vous serez prévenu dès qu\'il vous l\'aura envoyé.' }
  }
})
const main = computed(() => {
  if (!accepted.value) return null
  if (leasesFailed.value) return { label: 'Ma location', to: '/locataire/bail' }
  if (!lease.value || phase.value === 'draft') return null
  if (phase.value === 'awaiting_tenant') return { label: 'Lire et signer le bail', to: leaseSignLink(lease.value.id) }
  if (phase.value === 'awaiting_entry') return { label: 'Payer la caution et l\'avance', to: leaseEntryLink(lease.value.id) }
  return { label: 'Voir mon bail', to: `/locataire/bail?lease=${lease.value.id}` }
})
const listing = computed(() => {
  const pid = request.value?.unit?.property_id ?? request.value?.unit?.property?.id
  return pid ? `/biens/${pid}?unit=${request.value!.unit_id}` : null
})
/** Sans conversation ni bouton principal, « Voir l'annonce » n'est pas caché dans le menu. */
const listingButton = computed(() => !!listing.value && !main.value && !request.value?.conversation_id)
const menu = computed<ActionMenuItem[]>(() => [
  ...(listing.value && !listingButton.value ? [{ key: 'listing', label: 'Voir l\'annonce', icon: ExternalLink, to: listing.value }] : []),
  ...(pending.value ? [{ key: 'withdraw', label: 'Retirer ma candidature', icon: X, danger: true }] : [])
])
const facts = computed(() => {
  const r = request.value
  if (!r) return []
  return [
    ...(r.unit ? [{ label: 'Loyer', value: `${formatFcfa(Number(r.unit.price))} / mois` }] : []),
    { label: 'Envoyée', value: `Le ${day(r.created_at)}` },
    ...(r.desired_move_in_at ? [{ label: 'Emménagement souhaité', value: day(r.desired_move_in_at) }] : [])
  ]
})

const flash = ref('')
const withdrawing = ref(false)
const busy = ref(false)
async function withdraw() {
  busy.value = true
  error.value = ''
  try {
    await rentalApi.withdraw(id)
    withdrawing.value = false
    flash.value = 'Candidature retirée.'
    await load()
  } catch (e) {
    setError(e, 'La candidature n\'a pas pu être retirée.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <DataItemPage back-to="/locataire/candidatures" back-label="Mes candidatures" :state="state" :icon="FileText" what="cette candidature" missing-title="Cette candidature est introuvable" missing-text="Le lien est incomplet, ou elle a été envoyée avec un autre compte." :flash="flash" @retry="load">
    <template v-if="request">
      <DataItemHead :title="title" :text="situation.text" :hint="situation.hint" :error="withdrawing ? '' : error">
        <template #lead><DataIconTile :icon="FileText" :muted="!pending && !accepted" /></template>
        <template #badges><CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge></template>
        <DataSteps v-if="accepted && !leasesFailed && (!phase || leaseStepIndex(phase) <= 4)" class="mt-5" :steps="PREPARATION_STEPS" :current="leaseStepIndex(phase ?? 'draft')" />
        <template v-if="main || request.conversation_id || listing" #actions>
          <CoreButton v-if="main" class="max-sm:flex-1" @click="navigateTo(main.to)">{{ main.label }}</CoreButton>
          <CoreButton v-if="request.conversation_id" tone="secondary" class="inline-flex items-center gap-1.5" aria-label="Écrire au propriétaire" @click="navigateTo(`/locataire/messages?conversation=${request.conversation_id}`)"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />{{ main ? 'Écrire' : 'Écrire au propriétaire' }}</CoreButton>
          <CoreButton v-if="listingButton" tone="secondary" @click="navigateTo(listing!)">Voir l'annonce</CoreButton>
          <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="withdrawing = true; error = ''" />
        </template>
      </DataItemHead>

      <CoreConfirmModal v-if="withdrawing" title="Retirer ma candidature" text="Le propriétaire ne pourra plus vous retenir. Vous pourrez candidater à nouveau si le logement est encore disponible." confirm="Retirer" :busy="busy" :error="error" @close="withdrawing = false; error = ''" @confirm="withdraw" />
    </template>
    <template v-if="request" #side>
      <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 mb-3.5 text-[18px] font-bold">Votre candidature</h2>
        <DataFacts :items="facts" />
        <p v-if="request.message" class="mb-0 mt-4 whitespace-pre-line rounded-md bg-[var(--surface-page)] p-3.5 text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ request.message }}</p>
      </section>
    </template>
  </DataItemPage>
</template>
