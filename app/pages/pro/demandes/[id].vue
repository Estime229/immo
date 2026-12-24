<script setup lang="ts">
import { House, Megaphone, MessageCircle } from '@lucide/vue'
import type { HousingRequestOpenItem } from '~/types/tenant'
import type { PropertySearchResult } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { answeredFromResponses, daysAgoLabel, requestTitle, type AnsweredEntry } from '~/utils/housingRequest'

definePageMeta({ layout: 'pro' })

const id = String(useRoute().params.id)
const housingRequestsApi = useHousingRequestsApi()
const landlordPropertiesApi = useLandlordPropertiesApi()
/** Pas de lecture à l'unité dans l'API : on parcourt les demandes ouvertes, cent par cent. */
const { item: request, state, error, load, setError } = useItemDetail(id, async () => {
  const found: HousingRequestOpenItem[] = []
  for (let page = 1; page <= 5; page++) {
    const res = await housingRequestsApi.fetchOpen({ page, limit: 100 })
    found.push(...res.data)
    if (found.some(r => r.id === id) || found.length >= res.total || !res.data.length) break
  }
  return found
})

/** Logements du propriétaire. Un logement occupé n'est pas proposé, même si l'API l'accepte. */
const units = ref<{ id: string; label: string; price: number; occupied: boolean }[]>([])
const unitsState = ref<'loading' | 'success' | 'error'>('loading')
async function loadUnits() {
  unitsState.value = 'loading'
  try {
    const res = await landlordPropertiesApi.fetchMine({ limit: 100 })
    units.value = (res.data as PropertySearchResult[]).flatMap(p => (p.units ?? []).map(u => ({ id: u.id, label: `${u.name} — ${p.name}`, price: Number(u.price), occupied: u.unit_status === 'occupied' })))
    unitsState.value = 'success'
  } catch {
    unitsState.value = 'error'
  }
}
const answered = ref<AnsweredEntry | null>(null)
async function loadAnswered() {
  try {
    answered.value = answeredFromResponses(await housingRequestsApi.fetchMyResponses())[id] ?? null
  } catch {
    // Sans cette liste, l'API refuse de toute façon de proposer deux fois le même logement.
  }
}
onMounted(() => {
  load()
  loadUnits()
  loadAnswered()
})

const requester = computed(() => request.value?.requester_display_name ?? 'Un locataire')
const proposed = computed(() => (answered.value?.unitIds ?? []).map(uid => units.value.find(u => u.id === uid) ?? { id: uid, label: 'Logement', price: 0 }))
const proposable = computed(() => units.value.filter(u => !u.occupied && !answered.value?.unitIds.includes(u.id)))
const occupied = computed(() => units.value.filter(u => u.occupied).length)

const proposing = ref(false)
const busy = ref(false)
const flash = ref('')
async function propose({ unitId, message }: { unitId: string; message: string }) {
  busy.value = true
  error.value = ''
  try {
    const res = await housingRequestsApi.respond(id, unitId, message || undefined)
    answered.value = { unitIds: [...(answered.value?.unitIds ?? []), unitId], conversationId: res.conversation_id ?? answered.value?.conversationId ?? null }
    proposing.value = false
    flash.value = 'Logement proposé : le locataire est prévenu.'
  } catch (e) {
    setError(e, 'La proposition n\'a pas pu être envoyée.')
    // Déjà proposé depuis un autre appareil, ou demande fermée entre-temps : la page se met à jour.
    if (e instanceof ApiRequestError && e.status === 400) await loadAnswered()
  } finally {
    busy.value = false
  }
}

/** `POST /housing-requests/:id/respond` exige une identité validée (403 `error.KYC_REQUIRED`) : proposer un logement le montre au locataire. */
const { requireVerified } = useVerification()
function startProposing() {
  if (!requireVerified('proposer un logement')) return
  proposing.value = true
  error.value = ''
  flash.value = ''
}
</script>

<template>
  <DataItemPage back-to="/pro/demandes" back-label="Demandes" :state="state" :icon="Megaphone" what="cette demande" missing-title="Cette demande n'est plus ouverte" missing-text="Le locataire l'a fermée, ou le lien est incomplet. Vos conversations restent dans vos messages." :flash="flash" @retry="load">
    <template v-if="request">
      <DataItemHead :title="requestTitle(request, 'Logement recherché', true)" :subtitle="`${requester} · ${daysAgoLabel(request.created_at)}`" :error="proposing ? '' : error">
        <template #lead><DataIconTile :icon="Megaphone" /></template>
        <template v-if="answered" #badges><CoreBadge tone="ok">Déjà proposé</CoreBadge></template>
        <p class="mb-0 mt-5 whitespace-pre-line text-[16px] leading-[1.6] [overflow-wrap:anywhere]">{{ request.description }}</p>
        <p v-if="unitsState === 'success' && !proposable.length" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">
          <template v-if="!units.length">Pour proposer un logement, <NuxtLink to="/pro/biens/ajouter" class="font-bold text-green-700">ajoutez d'abord un bien</NuxtLink>.</template>
          <template v-else>Vous n'avez pas {{ answered ? 'd\'autre ' : 'de ' }}logement libre à proposer.</template>
        </p>
        <p v-else-if="unitsState === 'error'" class="mb-0 mt-4 text-[15px] text-danger-fg">Vos logements n'ont pas pu être chargés. <button type="button" class="font-bold underline" @click="loadUnits">Réessayer</button></p>
        <template v-if="proposable.length || answered" #actions>
          <CoreButton v-if="answered" class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" @click="navigateTo(answered.conversationId ? `/pro/messages?conversation=${answered.conversationId}` : '/pro/messages')"><MessageCircle class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />Conversation</CoreButton>
          <CoreButton v-if="proposable.length" :tone="answered ? 'secondary' : 'primary'" :class="answered ? '' : 'max-sm:flex-1'" @click="startProposing">{{ answered ? 'En proposer un autre' : 'Proposer un logement' }}</CoreButton>
        </template>
      </DataItemHead>

      <section v-if="proposed.length" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 mb-1.5 text-[18px] font-bold">{{ proposed.length > 1 ? 'Vos propositions' : 'Votre proposition' }}</h2>
        <p v-for="u in proposed" :key="u.id" class="m-0 flex min-h-12 items-center gap-3 border-b border-sand-200 py-2.5 text-[15px] last:border-b-0 last:pb-0">
          <House class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
          <span class="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">{{ u.label }}</span>
          <span v-if="u.price" class="flex-none">{{ formatFcfa(u.price) }}</span>
        </p>
      </section>

      <ProProposeUnitModal v-if="proposing" :request="request" :units="proposable" :occupied="occupied" :busy="busy" :error="error" @close="proposing = false; error = ''" @submit="propose" />
    </template>
    <template v-if="request" #side>
      <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
        <h2 class="m-0 mb-3.5 text-[18px] font-bold">Ce qu'il lui faut</h2>
        <DemandeCriteria :request="request" />
      </section>
    </template>
  </DataItemPage>
</template>
