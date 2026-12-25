<script setup lang="ts">
import { ArrowRight, BedDouble, CalendarDays, ChevronRight, Home, ListChecks, MessageSquare, Search, TriangleAlert, Wallet as WalletIcon } from '@lucide/vue'
import { REVIEW_DELAY } from '~/utils/kycStatus'
import { verificationTodo, type HomeTodo } from '~/utils/homeTodos'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { bookingPhase, PHASE_LABEL, PHASE_TONE } from '~/utils/bookings'
import { leasePhase, LEASE_PHASE_TONE, TENANT_LEASE_PHASE_LABEL } from '~/utils/leases'
import { housingPlaceLine } from '~/utils/housingCover'
import { displayName } from '~/utils/displayName'
import { tenantDepositTodos } from '~/utils/deposit'
import { buildHomeTodos, currentLeases, inventorySignSteps } from '~/utils/tenantDashboard'
import { buildJourneys, splitJourneys } from '~/utils/tenantJourneys'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

/**
 * Accueil du locataire (simplifié le 22/12/2026) : il répond à « que dois-je faire maintenant ? ».
 * « À faire » (trois lignes au plus), le logement actuel, puis deux lignes (démarches, solde).
 * Le détail a sa page : ne pas remettre ici de tuiles de chiffres ni de fil d'activité
 * (la cloche et le menu les donnent déjà).
 */
const wallet = useTenantWallet()
const { stage } = useVerification()
const { openPay } = usePaymentModal()
const reportOpen = useReportModal()

const bookingsApi = useBookingsApi()
const housingRequestsApi = useHousingRequestsApi()
const waitlistApi = useWaitlistApi()
const visitsApi = useVisitsApi()
const rentalApi = useRentalRequestsApi()
const inventoriesApi = useInventoriesApi()
const messagingApi = useMessagingApi()
const depositsApi = useDepositsApi()

// Baux et wallet : état partagé avec l'en-tête, l'écran du bail et la modale de paiement.
const leasesBlock = useTenantLeases()
const bookingsBlock = useFetchBlock(() => bookingsApi.fetchMine())
const housingRequestsBlock = useFetchBlock(() => housingRequestsApi.fetchMine())
const waitlistBlock = useFetchBlock(() => waitlistApi.fetchMine())
const visitsBlock = useFetchBlock(() => visitsApi.fetchMine('tenant'))
const requestsBlock = useFetchBlock(() => rentalApi.fetchMine('tenant'))
const depositsBlock = useFetchBlock(() => depositsApi.fetchMine())
const localBlocks = [bookingsBlock, housingRequestsBlock, waitlistBlock, visitsBlock, requestsBlock, depositsBlock]

/** Premier chargement seulement : une relecture après un paiement ne remplace pas la page par des squelettes. */
const ready = ref(false)
onMounted(async () => {
  void wallet.ensureLoaded()
  await Promise.allSettled([leasesBlock.ensureLoaded(), ...localBlocks.map(b => b.load())])
  await loadInventorySteps()
  ready.value = true
  // Un bail signé ou un loyer payé depuis une modale recharge les baux : les états des lieux suivent.
  watch(() => [leasesBlock.leases.value, stays.value.map(b => b.id).join()], loadInventorySteps)
})

function formatDate(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'short' })
}

/* ---- Mon logement : baux en cours, puis séjours payés en cours ou à venir ---- */
const stays = computed(() => bookingsBlock.items.value
  .filter(b => ['ongoing', 'upcoming'].includes(bookingPhase(b)))
  .sort((a, b) => a.check_in.localeCompare(b.check_in)))

const covers = useHousingCovers()
const housings = computed(() => [
  ...currentLeases(leasesBlock.leases.value).map(l => {
    const title = displayName(l.unit?.name || l.property?.name || 'Logement')
    const cover = covers.cover(l.property?.id, l.unit?.id)
    return {
      key: `lease-${l.id}`,
      isStay: false,
      to: `/locataire/bail?lease=${l.id}`,
      title,
      place: housingPlaceLine(title, cover, l.property?.name),
      photoUrl: cover === undefined ? undefined : cover?.photoUrl ?? null,
      badge: leasePhase(l) === 'active' ? 'Bail actif' : TENANT_LEASE_PHASE_LABEL[leasePhase(l)],
      tone: LEASE_PHASE_TONE[leasePhase(l)],
      detail: `${formatFcfaShort(Number(l.signed_rent))} / mois`,
      unitId: l.unit?.id,
      landlordId: l.landlord_id ?? l.landlord?.id,
      canReport: l.status === 'active'
    }
  }),
  ...stays.value.map(b => {
    const title = b.unit?.name ? displayName(b.unit.name) : 'Logement retiré de la plateforme'
    const cover = covers.cover(b.unit?.property_id, b.unit?.id)
    return {
      key: `stay-${b.id}`,
      isStay: true,
      to: `/locataire/reservations/${b.id}`,
      title,
      place: housingPlaceLine(title, cover),
      photoUrl: cover === undefined ? undefined : cover?.photoUrl ?? null,
      badge: PHASE_LABEL[bookingPhase(b)],
      tone: PHASE_TONE[bookingPhase(b)],
      detail: `${formatDate(b.check_in)} – ${formatDate(b.check_out)}`,
      unitId: b.unit_id as string | undefined,
      landlordId: b.landlord_id ?? undefined,
      canReport: false
    }
  })
])
const mainHousing = computed(() => housings.value[0] ?? null)
const otherHousings = computed(() => housings.value.slice(1))
const propertyIds = computed(() => [...currentLeases(leasesBlock.leases.value).map(l => l.property?.id), ...stays.value.map(b => b.unit?.property_id)])
watch(() => propertyIds.value.join(), () => covers.load(propertyIds.value), { immediate: true })

const housingFailed = computed(() => leasesBlock.state.value === 'error' || bookingsBlock.state.value === 'error')

const writing = ref(false)
const writeError = ref('')
async function writeLandlord() {
  const h = mainHousing.value
  if (!h?.unitId || !h.landlordId) return
  writing.value = true
  writeError.value = ''
  try {
    const conv = await messagingApi.openConversation(h.unitId, h.landlordId)
    await navigateTo({ path: '/locataire/messages', query: { conversation: conv.id } })
  } catch (e) {
    writeError.value = e instanceof ApiRequestError ? errorText(e.mapped, "La conversation n'a pas pu être ouverte.") : "La conversation n'a pas pu être ouverte."
  } finally {
    writing.value = false
  }
}

/* ---- À faire ---- */
/* États des lieux à signer : un appel par bail en cours, et par séjour payé en cours ou à venir. */
const inventorySteps = ref<ReturnType<typeof inventorySignSteps>>([])
const inventoriesFailed = ref(false)
let inventoryRun = 0
async function loadInventorySteps() {
  const run = ++inventoryRun
  let failed = false
  const fail = () => { failed = true; return [] }
  const relevant = leasesBlock.leases.value.filter(l => ['awaiting_entry', 'active', 'notice', 'terminated'].includes(leasePhase(l)))
  const lists = await Promise.all([
    ...relevant.map(async l => (await inventoriesApi.fetchByLease(l.id).catch(fail)).map(inv => ({ inv, place: l.unit?.name ?? 'votre logement' }))),
    ...stays.value.map(async b => (await inventoriesApi.fetchByBooking(b.id).catch(fail)).map(inv => ({ inv, place: b.unit?.name ?? 'votre séjour' })))
  ])
  // Une lecture plus récente est partie entre-temps : ses résultats priment.
  if (run !== inventoryRun) return
  inventoriesFailed.value = failed
  inventorySteps.value = inventorySignSteps(lists.flat())
}

const journeys = computed(() => buildJourneys({
  visits: visitsBlock.items.value,
  requests: requestsBlock.items.value,
  leases: leasesBlock.leases.value,
  bookings: bookingsBlock.items.value,
  housingRequests: housingRequestsBlock.items.value,
  waitlist: waitlistBlock.items.value
}))
const steps = computed(() => buildHomeTodos({
  leases: leasesBlock.leases.value,
  bookings: bookingsBlock.items.value,
  housingRequests: housingRequestsBlock.items.value,
  waitlist: waitlistBlock.items.value,
  inventorySteps: inventorySteps.value,
  journeys: journeys.value
}))
/** Les retards, puis la caution à défendre (7 jours). L'identité passe devant seulement si la pièce est refusée. */
const todos = computed<HomeTodo[]>(() => {
  const kyc = verificationTodo(stage.value, 'locataire')
  return [
    ...steps.value.filter(t => t.late),
    ...tenantDepositTodos(depositsBlock.items.value),
    ...(kyc?.late ? [kyc] : []),
    ...steps.value.filter(t => !t.late),
    ...(kyc && !kyc.late ? [kyc] : [])
  ]
})

/* ---- Démarches en cours : un séjour payé est déjà dans « Mon logement » ---- */
const ongoing = computed(() => splitJourneys(journeys.value).ongoing.filter(j => !(j.kind === 'sejour' && j.urgency === 'upcoming')))
const ONGOING_SHOWN = 3

/* ---- Solde ---- */
const balance = wallet.balanceTotal
const walletKnown = computed(() => wallet.state.value !== 'loading' && wallet.state.value !== 'idle' && wallet.state.value !== 'error')
/** Sans logement, un solde vide n'apprend rien ; un solde en erreur ou non nul reste visible. */
const showWallet = computed(() => !!mainHousing.value || !walletKnown.value || balance.value !== 0)

/* ---- Erreurs : un seul bandeau, et jamais « tout est à jour » si une source manque ---- */
const todoFailed = computed(() => leasesBlock.state.value === 'error' || inventoriesFailed.value || localBlocks.some(b => b.state.value === 'error'))
const somethingFailed = computed(() => todoFailed.value || wallet.state.value === 'error')
async function retryAll() {
  if (wallet.state.value === 'error') void wallet.reload()
  await Promise.allSettled([
    ...(leasesBlock.state.value === 'error' ? [leasesBlock.reload()] : []),
    ...localBlocks.filter(b => b.state.value === 'error').map(b => b.load())
  ])
  if (inventoriesFailed.value) await loadInventorySteps()
}
</script>

<template>
  <div class="@container animate-[im-fade_.3s_ease_backwards]">
    <div v-if="!ready" class="flex flex-col gap-4.5" aria-busy="true">
      <DataSkeletonCard :height="96" :lines="1" />
      <DataSkeletonCard :height="200" :lines="2" />
    </div>

    <template v-else>
      <FeedbackPartialError v-if="somethingFailed" class="mb-5" @retry="retryAll" />

      <p v-if="stage === 'review'" class="mb-5 mt-0 text-[15px] text-[var(--text-muted)]">Votre pièce d'identité est en cours d'examen : réponse {{ REVIEW_DELAY }}.</p>

      <!-- 1. À faire. Sans logement, pas de « tout est à jour » : la recherche prend la place. -->
      <HomeTodoList :items="todos" :quiet="todoFailed || !mainHousing" />

      <!-- 2. Le logement actuel, ou de quoi en trouver un. -->
      <section v-if="mainHousing" class="mb-4.5">
        <h2 class="mb-3 mt-0 text-[18px] font-bold">{{ mainHousing.isStay ? 'Mon séjour' : 'Mon logement' }}</h2>
        <DataHousingCard :to="mainHousing.to" :title="mainHousing.title" :place="mainHousing.place" :photo-url="mainHousing.photoUrl" :badge="mainHousing.badge" :badge-tone="mainHousing.tone">
          <span class="flex items-center gap-1.5 text-[16px] font-bold text-green-900">
            <CalendarDays v-if="mainHousing.isStay" class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />{{ mainHousing.detail }}
          </span>
          <template v-if="mainHousing.canReport || (mainHousing.unitId && mainHousing.landlordId)" #actions>
            <button v-if="mainHousing.canReport" type="button" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-[var(--text-secondary)] hover:text-green-700" @click="reportOpen = true">
              <TriangleAlert class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Signaler un problème
            </button>
            <button v-if="mainHousing.unitId && mainHousing.landlordId" type="button" class="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-[var(--text-secondary)] hover:text-green-700 disabled:opacity-60" :disabled="writing" @click="writeLandlord">
              <MessageSquare class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />{{ writing ? 'Ouverture…' : 'Écrire au propriétaire' }}
            </button>
            <p v-if="writeError" class="m-0 w-full text-[14px] font-semibold text-danger-fg" role="alert">{{ writeError }}</p>
          </template>
        </DataHousingCard>
        <NuxtLink v-for="h in otherHousings" :key="h.key" :to="h.to" class="mt-3 flex min-h-14 items-center gap-3 rounded-card bg-white px-5 py-3.5 text-inherit no-underline shadow-soft">
          <component :is="h.isStay ? BedDouble : Home" class="h-5 w-5 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-bold">{{ h.title }}</span>
            <span class="mt-0.5 block text-[14px] text-[var(--text-muted)]">{{ h.badge }} · {{ h.detail }}</span>
          </span>
          <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
        </NuxtLink>
      </section>
      <p v-else-if="housingFailed" class="mb-4.5 mt-0 text-[15px] text-[var(--text-muted)]">Votre logement ne peut pas s'afficher pour le moment.</p>
      <template v-else>
        <section v-if="ongoing.length" class="mb-7">
          <h2 class="mb-3 mt-0 text-[18px] font-bold">Mes démarches en cours</h2>
          <div class="rounded-card bg-white px-5 py-1.5 shadow-soft">
            <NuxtLink v-for="j in ongoing.slice(0, ONGOING_SHOWN)" :key="j.key" :to="j.to" class="flex items-center gap-3 border-b border-sand-200 py-3.5 text-inherit no-underline last:border-b-0">
              <span class="min-w-0 flex-1">
                <span class="block text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{{ j.title }}</span>
                <span class="mt-0.5 block text-[14px] text-[var(--text-secondary)]">{{ [j.status, j.detail].filter(Boolean).join(' · ') }}</span>
              </span>
              <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink v-if="ongoing.length > ONGOING_SHOWN" to="/locataire/demarches" class="flex min-h-12 items-center gap-1 text-[15px] font-bold text-green-700">Voir les {{ ongoing.length }} démarches <ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /></NuxtLink>
          </div>
        </section>
        <FeedbackEmptyState
          class="mb-4.5"
          :compact="todos.length > 0 || ongoing.length > 0"
          :icon="Search"
          :title="todos.length || ongoing.length ? 'Continuer à chercher' : 'Trouvez votre logement'"
          description="À louer au mois ou à la nuit."
          action-label="Chercher un logement"
          to="/recherche"
          :action-tone="todos.length ? 'secondary' : 'primary'"
          :suggest="!todos.length && !ongoing.length"
        />
      </template>

      <!-- 3. Le reste tient en lignes : chacune ouvre sa page. -->
      <div v-if="(mainHousing && ongoing.length) || showWallet" class="divide-y divide-sand-200 rounded-card bg-white px-5 shadow-soft">
        <div v-if="mainHousing && ongoing.length" class="flex min-h-14 items-center gap-3 py-2">
          <ListChecks class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          <p class="m-0 min-w-0 flex-1 text-[15px]">{{ ongoing.length > 1 ? `${ongoing.length} démarches en cours` : '1 démarche en cours' }}</p>
          <NuxtLink to="/locataire/demarches" class="inline-flex min-h-11 flex-none items-center text-[15px] font-bold text-green-700">Voir</NuxtLink>
        </div>
        <div v-if="showWallet" class="flex min-h-14 items-center gap-3 py-2">
          <WalletIcon class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
          <!-- Un solde inconnu ne s'affiche jamais « 0 F ». -->
          <NuxtLink to="/locataire/wallet" class="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 text-[15px] text-inherit no-underline hover:text-green-700">
            Solde : <span class="whitespace-nowrap font-bold">{{ walletKnown ? formatFcfaShort(balance) : wallet.state.value === 'error' ? 'indisponible' : '…' }}</span>
          </NuxtLink>
          <button type="button" class="min-h-11 flex-none text-[15px] font-bold text-green-700" @click="openPay('recharge')">Recharger</button>
        </div>
      </div>
    </template>
  </div>
</template>
