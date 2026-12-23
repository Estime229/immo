<script setup lang="ts">
import { CalendarClock, Check, FileSignature, MessageCircle, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { VisitActionKind } from '~/components/pro/VisitActionModal.vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { frDayTime } from '~/utils/dates'
import { visitBucket, visitDate, visitExpired, visitMoved, visitState } from '~/utils/visits'

definePageMeta({ layout: 'pro' })

const id = String(useRoute().params.id)
const visitsApi = useVisitsApi()
const messagingApi = useMessagingApi()
const tenantCounts = useProTenantCounts()
const { item: visit, state, error, now, load, setError } = useItemDetail(id, async () => {
  const all = await visitsApi.fetchMine('landlord')
  tenantCounts.set('visites', all.filter(v => visitBucket(v) === 'todo').length)
  return all
})
onMounted(load)

const guest = computed(() => `${visit.value?.tenant?.first_name ?? ''} ${visit.value?.tenant?.last_name ?? ''}`.trim() || 'Candidat')
const unitLabel = computed(() => [visit.value?.unit?.name ?? 'Logement supprimé', visit.value?.unit?.property?.name].filter(Boolean).join(' — '))
const propertyId = computed(() => visit.value?.unit?.property_id ?? visit.value?.unit?.property?.id ?? null)
const bucket = computed(() => (visit.value ? visitBucket(visit.value, now.value) : null))
const status = computed(() => (visit.value ? visitState(visit.value, 'landlord', now.value) : { text: '', tone: 'neutral' as const }))
const hint = computed(() => {
  const v = visit.value
  if (!v) return ''
  if (visitExpired(v, now.value)) return 'L\'heure est passée sans réponse de votre part. Le candidat peut redemander une visite.'
  if (v.status === 'rejected') return v.rejection_reason ? `Votre motif : ${v.rejection_reason}` : ''
  if (bucket.value === 'todo') return 'Le candidat attend votre réponse.'
  if (bucket.value === 'to_close') return 'Dites-nous si elle a eu lieu : vous pourrez ensuite proposer un bail.'
  if (v.status === 'completed') return 'Le logement lui plaît ? Vous pouvez lui proposer un bail.'
  return ''
})

const menu = computed<ActionMenuItem[]>(() => {
  if (bucket.value === 'todo') return [{ key: 'write', label: 'Écrire au candidat', icon: MessageCircle }, { key: 'reject', label: 'Refuser la visite', icon: X, danger: true }]
  if (bucket.value === 'upcoming') return [{ key: 'reschedule', label: 'Changer l\'horaire', icon: CalendarClock }, { key: 'cancel', label: 'Annuler la visite', icon: X, danger: true }]
  if (bucket.value === 'to_close') return [{ key: 'cancel', label: 'Annuler la visite', icon: X, danger: true }]
  return []
})
const asking = ref<VisitActionKind | null>(null)
function ask(kind: VisitActionKind) {
  error.value = ''
  flash.value = ''
  asking.value = kind
}
function onMenu(key: string) {
  if (key === 'write') write()
  else ask(key as VisitActionKind)
}

const busy = ref(false)
const flash = ref('')
async function run(action: () => Promise<unknown>, success: string) {
  busy.value = true
  error.value = ''
  flash.value = ''
  try {
    await action()
    asking.value = null
    flash.value = success
    await load()
  } catch (e) {
    if (e instanceof ApiRequestError && (e.status ?? 0) >= 500) {
      // L'API peut avoir enregistré malgré une 5xx (#11) : on relit avant d'inviter à recommencer.
      asking.value = null
      await load()
      error.value = 'Le serveur n\'a pas confirmé l\'action, mais elle a peut-être été enregistrée. Vérifiez l\'état de la visite ci-dessus avant de réessayer.'
    } else setError(e, 'L\'action a échoué.')
  } finally {
    busy.value = false
  }
}
function confirmSlot() {
  run(() => visitsApi.confirm(id), `Visite confirmée : ${guest.value} est prévenu.`)
}
function complete() {
  run(() => visitsApi.complete(id), 'Visite marquée comme réalisée.')
}
function submit({ iso, reason }: { iso?: string; reason?: string }) {
  // « Autre horaire » confirme directement à cette heure ; une visite déjà confirmée passe par /reschedule.
  if (asking.value === 'propose') run(() => visitsApi.confirm(id, iso), `Visite confirmée à ce nouvel horaire : ${guest.value} est prévenu.`)
  else if (asking.value === 'reschedule') run(() => visitsApi.reschedule(id, iso!), `Horaire changé : ${guest.value} est prévenu.`)
  else if (asking.value === 'reject') run(() => visitsApi.reject(id, reason), `Visite refusée : ${guest.value} est prévenu, avec votre motif.`)
  else if (asking.value === 'cancel') run(() => visitsApi.cancel(id), `Visite annulée : ${guest.value} est prévenu.`)
}
const contacting = ref(false)
async function write() {
  const v = visit.value
  const tenantId = v?.tenant?.id ?? v?.tenant_id
  if (!v || !tenantId) return
  contacting.value = true
  error.value = ''
  try {
    const conv = await messagingApi.openConversation(v.unit_id, tenantId)
    await navigateTo(`/pro/messages?conversation=${conv.id}`)
  } catch (e) {
    setError(e, 'La conversation n\'a pas pu être ouverte.')
  } finally {
    contacting.value = false
  }
}
</script>

<template>
  <DataItemPage back-to="/pro/visites" back-label="Visites" :state="state" :icon="CalendarClock" what="cette visite" missing-title="Cette visite est introuvable" missing-text="Elle ne concerne pas un de vos logements, ou le lien est incomplet." :flash="flash" @retry="load">
    <DataItemHead v-if="visit" :title="guest" :subtitle="unitLabel" :subtitle-to="visit.unit && propertyId ? `/pro/biens/fiche?id=${propertyId}` : null" :text="frDayTime(visitDate(visit))" :hint="hint" :error="asking ? '' : error">
      <template #lead><DataDateTile :date="visitDate(visit)" :muted="bucket === 'history'" /></template>
      <template #badges><CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge></template>
      <p v-if="visitMoved(visit)" class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Horaire demandé au départ : {{ frDayTime(visit.requested_at) }}.</p>
      <p v-if="visit.note" class="mb-0 mt-4 whitespace-pre-line rounded-md bg-[var(--surface-page)] p-3.5 text-[15px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">«&nbsp;{{ visit.note }}&nbsp;»</p>
      <template v-if="bucket !== 'history' || (visit.status === 'completed' && visit.unit)" #actions>
        <template v-if="bucket === 'todo'">
          <CoreButton class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" :disabled="busy" @click="confirmSlot"><Check class="h-4 w-4 max-sm:hidden" :stroke-width="2.2" aria-hidden="true" />{{ busy && !asking ? 'Un instant…' : 'Confirmer' }}</CoreButton>
          <CoreButton tone="secondary" :disabled="busy" @click="ask('propose')">Autre horaire</CoreButton>
        </template>
        <template v-else>
          <CoreButton v-if="bucket === 'to_close'" class="max-sm:flex-1" :disabled="busy" @click="complete">Oui, elle a eu lieu</CoreButton>
          <CoreButton v-else-if="visit.status === 'completed'" class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" @click="navigateTo(`/pro/baux/nouveau?tenantId=${visit.tenant_id}&unitId=${visit.unit_id}`)"><FileSignature class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />Proposer un bail</CoreButton>
          <CoreButton tone="secondary" class="inline-flex items-center gap-1.5" :disabled="contacting" aria-label="Écrire au candidat" @click="write"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Écrire</CoreButton>
        </template>
        <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="onMenu" />
      </template>
    </DataItemHead>
    <ProVisitActionModal v-if="asking" :kind="asking" :guest="guest" :busy="busy" :error="error" @close="asking = null; error = ''" @submit="submit" />
  </DataItemPage>
</template>
