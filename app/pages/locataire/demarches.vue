<script setup lang="ts">
import { ChevronDown, Search } from '@lucide/vue'
import { buildJourneys, splitJourneys } from '~/utils/tenantJourneys'

definePageMeta({ layout: 'locataire' })

/**
 * « Mes démarches » : visites, candidatures, baux en préparation, séjours, demandes de logement et
 * liste d'attente réunis, une ligne par logement avec son étape (voir utils/tenantJourneys). Les pages Visites,
 * Candidatures, Séjours et Demandes restent, pour le détail et l'historique complet.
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
const showFinished = ref(false)
</script>

<template>
  <div class="max-w-[880px] animate-[im-fade_.3s_ease_backwards]">
    <!-- Un seul bandeau d'erreur pour la page (audit D7). -->
    <FeedbackPartialError
      v-if="failed && !loading"
      class="mb-5"
      :text="allFailed ? 'Vos démarches n\'ont pas pu se charger.' : 'Une partie de vos démarches n\'a pas pu se charger.'"
      @retry="retry"
    />

    <div v-if="loading && !journeys.length" class="flex flex-col gap-3.5">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="150" :lines="1" />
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
      <section v-if="groups.todo.length" class="mb-7">
        <h2 class="mb-3 mt-0 text-[18px] font-bold">À faire <span class="font-mono text-[15px] text-[var(--text-faint)]">· {{ groups.todo.length }}</span></h2>
        <div class="flex flex-col gap-3.5">
          <TenantJourneyCard v-for="j in groups.todo" :key="j.key" :journey="j" />
        </div>
      </section>

      <section v-if="groups.ongoing.length" class="mb-7">
        <h2 class="mb-3 mt-0 text-[18px] font-bold">En cours <span class="font-mono text-[15px] text-[var(--text-faint)]">· {{ groups.ongoing.length }}</span></h2>
        <div class="flex flex-col gap-3.5">
          <TenantJourneyCard v-for="j in groups.ongoing" :key="j.key" :journey="j" />
        </div>
      </section>

      <p v-if="!groups.todo.length && !groups.ongoing.length" class="mb-7 mt-0 rounded-md bg-ok-bg p-3.5 text-[15px] font-semibold text-green-900">Rien en cours : toutes vos démarches sont terminées.</p>

      <section v-if="groups.finished.length">
        <button type="button" class="flex min-h-12 w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 text-left text-[15px] font-bold text-[var(--text-secondary)]" :aria-expanded="showFinished" @click="showFinished = !showFinished">
          <span class="flex-1">Démarches terminées <span class="font-mono text-[var(--text-faint)]">· {{ groups.finished.length }}</span></span>
          <ChevronDown class="h-[18px] w-[18px] transition-transform" :class="showFinished ? 'rotate-180' : ''" :stroke-width="1.9" aria-hidden="true" />
        </button>
        <div v-if="showFinished" class="mt-3.5 flex flex-col gap-3.5">
          <TenantJourneyCard v-for="j in groups.finished" :key="j.key" :journey="j" compact />
        </div>
      </section>
    </template>

    <p v-if="!loading" class="mb-0 mt-6 text-[15px] text-[var(--text-muted)]">
      Vous ne trouvez pas ?
      <NuxtLink to="/locataire/demandes" class="inline-flex min-h-11 items-center font-bold text-green-700">Publier une demande de logement</NuxtLink>
    </p>
  </div>
</template>
