<script setup lang="ts">
import { BedDouble, BellOff, BellRing, ChevronDown, ChevronRight, House, Megaphone, Search } from '@lucide/vue'
import type { WaitlistEntry } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { buildJourneys, splitJourneys } from '~/utils/tenantJourneys'

definePageMeta({ layout: 'locataire' })

/**
 * « Mes démarches » : visites, candidatures, baux en préparation, séjours, demandes de logement et
 * liste d'attente réunis, une ligne par logement : où ça en est, et un bouton s'il y a quelque chose à
 * faire (voir utils/tenantJourneys). La ligne ouvre la page de détail, qui montre les étapes.
 */
const visitsApi = useVisitsApi()
const rentalApi = useRentalRequestsApi()
const bookingsApi = useBookingsApi()
const housingRequestsApi = useHousingRequestsApi()
const waitlistApi = useWaitlistApi()

const visitsBlock = useFetchBlock(() => visitsApi.fetchMine('tenant'))
const requestsBlock = useFetchBlock(() => rentalApi.fetchMine('tenant'))
const bookingsBlock = useFetchBlock(() => bookingsApi.fetchMine())
const housingBlock = useFetchBlock(() => housingRequestsApi.fetchMine())
const waitlistBlock = useFetchBlock(() => waitlistApi.fetchMine())
const leasesBlock = useTenantLeases()

onMounted(() => {
  Promise.allSettled([visitsBlock.load(), requestsBlock.load(), bookingsBlock.load(), housingBlock.load(), waitlistBlock.load(), leasesBlock.ensureLoaded()])
  // Tout est lu ici : sans cela, la pastille du menu ne partirait qu'en ouvrant chaque page de détail.
  useCandidaturesBadge().markAllSeen()
  useLandlordReservationsBadge().markAllSeen()
})

const states = computed(() => [visitsBlock.state.value, requestsBlock.state.value, bookingsBlock.state.value, housingBlock.state.value, waitlistBlock.state.value, leasesBlock.state.value])
const loading = computed(() => states.value.some(s => s === 'idle' || s === 'loading'))
const failed = computed(() => states.value.includes('error'))
const allFailed = computed(() => states.value.every(s => s === 'error'))
function retry() {
  if (visitsBlock.state.value === 'error') visitsBlock.load()
  if (requestsBlock.state.value === 'error') requestsBlock.load()
  if (bookingsBlock.state.value === 'error') bookingsBlock.load()
  if (housingBlock.state.value === 'error') housingBlock.load()
  if (waitlistBlock.state.value === 'error') waitlistBlock.load()
  if (leasesBlock.state.value === 'error') leasesBlock.reload()
}

const journeys = computed(() => buildJourneys({
  visits: visitsBlock.items.value,
  requests: requestsBlock.items.value,
  leases: leasesBlock.leases.value,
  bookings: bookingsBlock.items.value,
  housingRequests: housingBlock.items.value,
  waitlist: waitlistBlock.items.value
}))
const groups = computed(() => splitJourneys(journeys.value))
const sections = computed(() => [
  { key: 'todo', title: 'À faire', rows: groups.value.todo },
  { key: 'ongoing', title: 'En cours', rows: groups.value.ongoing }
].filter(s => s.rows.length).map(s => ({ ...s, hasMenu: s.rows.some(j => j.kind === 'attente') })))
const showFinished = ref(false)

/* ---- Quitter une liste d'attente ---- */
const user = useAuthUser()
const leaving = ref<WaitlistEntry | null>(null)
const leaveBusy = ref(false)
const leaveError = ref('')
function askLeave(key: string) {
  leaveError.value = ''
  leaving.value = waitlistBlock.items.value.find(w => `attente-${w.id}` === key) ?? null
}
async function leave() {
  if (!leaving.value || !user.value) return
  leaveBusy.value = true
  leaveError.value = ''
  try {
    await waitlistApi.removeEntry(leaving.value.unit_id, user.value.id)
    leaving.value = null
    await waitlistBlock.load()
  } catch (e) {
    leaveError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Vous êtes toujours sur la liste : réessayez.') : 'Vous êtes toujours sur la liste : réessayez.'
  } finally {
    leaveBusy.value = false
  }
}
const ICON = { location: House, sejour: BedDouble, demande: Megaphone, attente: BellRing } as const
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <!-- Un seul bandeau d'erreur pour la page (audit D7). -->
    <FeedbackPartialError
      v-if="failed && !loading"
      class="mb-5"
      :text="allFailed ? 'Vos démarches n\'ont pas pu se charger.' : 'Une partie de vos démarches n\'a pas pu se charger.'"
      @retry="retry"
    />

    <div v-if="loading && !journeys.length" class="flex flex-col gap-3.5">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>

    <FeedbackEmptyState
      v-else-if="!journeys.length && !allFailed"
      :icon="Search"
      title="Aucune démarche pour l'instant"
      description="Trouvez un logement : demandez une visite, candidatez ou réservez un séjour. Tout se suivra ici."
      action-label="Chercher un logement"
      to="/recherche"
      suggest
    />

    <template v-else>
      <section v-for="s in sections" :key="s.key" class="mb-7">
        <h2 class="mb-3 mt-0 text-[18px] font-bold">{{ s.title }} <span class="text-[15px] text-[var(--text-faint)]">· {{ s.rows.length }}</span></h2>
        <ul class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
          <DataListRow v-for="j in s.rows" :key="j.key" :to="j.to" :title="j.title" :subtitle="j.subtitle ?? undefined">
            <template #lead><DataIconTile :icon="ICON[j.kind]" /></template>
            <DataRowState :text="j.status" :tone="j.tone" :detail="j.detail" />
            <template v-if="j.action" #action>
              <NuxtLink :to="j.action.to" class="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-pill bg-[image:var(--action-primary)] px-5 text-[14px] font-bold text-white shadow-action">{{ j.action.label }}</NuxtLink>
            </template>
            <!-- Une ligne du bloc a un menu : les autres gardent sa place, pour des colonnes alignées. -->
            <template v-if="s.hasMenu" #menu>
              <CoreActionMenu v-if="j.kind === 'attente'" class="z-[1]" :label="`Actions pour ${j.title}`" :items="[{ key: 'leave', label: 'Quitter la liste d\'attente', icon: BellOff, danger: true }]" @select="askLeave(j.key)" />
              <span v-else class="grid place-items-center text-[var(--text-faint)] sm:w-11" aria-hidden="true"><ChevronRight v-if="!j.action" class="h-[18px] w-[18px]" :stroke-width="1.9" /></span>
            </template>
          </DataListRow>
        </ul>
      </section>

      <p v-if="!groups.todo.length && !groups.ongoing.length" class="mb-7 mt-0 rounded-md bg-ok-bg p-3.5 text-[15px] font-semibold text-green-900">Rien en cours : toutes vos démarches sont terminées.</p>

      <section v-if="groups.finished.length">
        <button type="button" class="flex min-h-12 w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 text-left text-[15px] font-bold text-[var(--text-secondary)]" :aria-expanded="showFinished" @click="showFinished = !showFinished">
          <span class="flex-1">Démarches terminées <span class="font-mono text-[var(--text-faint)]">· {{ groups.finished.length }}</span></span>
          <ChevronDown class="h-[18px] w-[18px] transition-transform" :class="showFinished ? 'rotate-180' : ''" :stroke-width="1.9" aria-hidden="true" />
        </button>
        <ul v-if="showFinished" class="m-0 mt-3.5 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
          <DataListRow v-for="j in groups.finished" :key="j.key" :to="j.to" :title="j.title" :subtitle="j.subtitle ?? undefined">
            <template #lead><DataIconTile :icon="ICON[j.kind]" muted /></template>
            <DataRowState :text="j.status" :detail="j.detail" />
          </DataListRow>
        </ul>
      </section>
    </template>

    <CoreConfirmModal v-if="leaving" title="Quitter la liste d'attente ?" :text="`Vous ne serez pas prévenu quand ${leaving.unit?.name ?? 'ce logement'} se libérera.`" confirm="Quitter la liste" keep="Rester inscrit" :busy="leaveBusy" :error="leaveError" @close="leaving = null" @confirm="leave" />

    <p v-if="!loading" class="mb-0 mt-6 text-[15px] text-[var(--text-muted)]">
      Vous ne trouvez pas ?
      <NuxtLink to="/locataire/demandes" class="inline-flex min-h-11 items-center font-bold text-green-700">Publier une demande de logement</NuxtLink>
    </p>
  </div>
</template>
