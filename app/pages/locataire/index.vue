<script setup lang="ts">
import { ArrowRight, BedDouble, CalendarClock, CalendarDays, ClipboardCheck, FileSignature, Home, ListChecks, Megaphone, MessageSquare, Wallet as WalletIcon } from '@lucide/vue'
import type { Component } from 'vue'
import type { StatTileTone } from '~/components/data/StatTile.vue'
import type { BookingSummary } from '~/types/tenant'
import type { GuideStep } from '~/components/layout/GuideChecklist.vue'
import { REVIEW_DELAY, verificationLink } from '~/utils/kycStatus'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { bookingPhase, PHASE_LABEL, PHASE_TONE } from '~/utils/bookings'
import { leasePhase, LEASE_PHASE_TONE, TENANT_LEASE_PHASE_LABEL } from '~/utils/leases'
import { walletBreakdown, walletBreakdownLine } from '~/utils/wallet'
import { housingPlaceLine } from '~/utils/housingCover'
import { displayName } from '~/utils/displayName'
import {
  buildActivityFeed, buildNextSteps, findLateLeaseInvoice, findUpcomingLeaseInvoice, inventorySignSteps, upcomingRentStepKey,
  type DashboardStepKind, type LeaseInvoiceInfo
} from '~/utils/tenantDashboard'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const wallet = useTenantWallet()
const { canAct: identityVerified } = useVerification()
const { openPay } = usePaymentModal()

/** Un seul solde, et ce qui en est réservé au logement — le mot « tirelire » et son explication ne sont plus montrés ici. */
const walletSplit = computed(() => walletBreakdown(wallet.wallet.value?.balance_total, wallet.wallet.value?.balance_savings))
const walletSplitLine = computed(() => walletBreakdownLine(walletSplit.value, formatFcfaShort))

const bookingsApi = useBookingsApi()
const housingRequestsApi = useHousingRequestsApi()
const waitlistApi = useWaitlistApi()
const signalsApi = useSignalsApi()
const notificationsApi = useNotificationsApi()
const messagingApi = useMessagingApi()

// Baux et wallet : état partagé avec la sidebar / l'écran de bail / la modale de paiement.
const leasesBlock = useTenantLeases()
const bookingsBlock = useFetchBlock(() => bookingsApi.fetchMine())
const housingRequestsBlock = useFetchBlock(() => housingRequestsApi.fetchMine())
const waitlistBlock = useFetchBlock(() => waitlistApi.fetchMine())
const signalsBlock = useFetchBlock(() => signalsApi.list())
const notificationsBlock = useFetchBlock(() => notificationsApi.list())

onMounted(() => {
  // Promise.allSettled : un échec sur un bloc (ex. liste d'attente) ne doit
  // jamais vider le reste du tableau de bord — voir 12-INTEGRATION-LOCATAIRE.md, IL1.
  Promise.allSettled([
    leasesBlock.ensureLoaded(),
    wallet.ensureLoaded(),
    bookingsBlock.load(),
    housingRequestsBlock.load(),
    waitlistBlock.load(),
    signalsBlock.load(),
    notificationsBlock.load()
  ])
})

/* ---- Parcours « Bien démarrer » : chaque étape se coche d'après les données réelles ---- */
const guideReady = computed(() => [leasesBlock.state.value, bookingsBlock.state.value, housingRequestsBlock.state.value].every(s => s === 'success' || s === 'empty'))
const guideSteps = computed<GuideStep[]>(() => {
  const activity = bookingsBlock.items.value.length + housingRequestsBlock.items.value.length + leasesBlock.leases.value.length
  return [
    { key: 'kyc', title: 'Vérifier mon identité', text: `Votre pièce d'identité ou votre permis, validés ${REVIEW_DELAY} : pour visiter, candidater et signer un bail. Pour payer un séjour, il suffit de l'avoir déposée.`, to: verificationLink('/locataire'), cta: 'Vérifier', done: identityVerified.value },
    { key: 'search', title: 'Trouver un logement', text: 'Cherchez, visitez, puis candidatez ou réservez.', to: '/recherche', cta: 'Chercher', done: activity > 0 },
    { key: 'lease', title: 'Signer mon bail', text: "Le bail et l'état des lieux se signent dans l'application.", to: '/locataire/bail', cta: 'Ma location', done: leasesBlock.leases.value.length > 0 }
  ]
})

function formatDate(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'short' })
}

/* ---- Loyer : bannière de retard, sinon carte « Prochain loyer » ---- */
const lateInfo = computed(() => findLateLeaseInvoice(leasesBlock.leases.value))
const dashAlert = computed(() => {
  const info = lateInfo.value
  if (!info) return ''
  return `Le loyer de ${info.lease.unit?.name ?? 'votre logement'} — ${formatFcfa(Number(info.invoice.amount))} — était dû le ${formatDate(info.invoice.due_date)}`
})
/**
 * Le retard garde la priorité : une seule invitation à payer en haut de page,
 * la plus urgente. L'échéance à venir reste alors visible dans « Prochaines étapes ».
 */
const upcomingInfo = computed(() => (lateInfo.value ? null : findUpcomingLeaseInvoice(leasesBlock.leases.value)))
/** Même parcours pour un loyer en retard ou à venir : l'écran du bail ouvre le paiement de cette échéance (`?pay=`). */
function payLeaseInvoice(info: LeaseInvoiceInfo | null) {
  navigateTo(info ? `/locataire/bail?lease=${info.lease.id}&pay=${info.invoice.id}` : '/locataire/bail')
}

/*
 * ---- Mes logements : baux, puis séjours courte durée en cours ou à venir ----
 * Cartes à photo, sur le modèle de la recherche (audit Airbnb, D5) : la photo
 * et le lieu viennent de la fiche publique du bien, le bail ne donnant que son nom.
 */
const covers = useHousingCovers()
const leaseCards = computed(() => leasesBlock.leases.value.map(l => {
  const late = lateInfo.value?.lease.id === l.id
  const title = displayName(l.unit?.name || l.property?.name || 'Logement')
  const cover = covers.cover(l.property?.id, l.unit?.id)
  return {
    id: l.id,
    title,
    place: housingPlaceLine(title, cover, l.property?.name),
    photoUrl: cover === undefined ? undefined : cover?.photoUrl ?? null,
    rentFmt: formatFcfaShort(Number(l.signed_rent)),
    statusLabel: late ? 'En retard' : TENANT_LEASE_PHASE_LABEL[leasePhase(l)],
    tone: late ? 'danger' as const : LEASE_PHASE_TONE[leasePhase(l)]
  }
}))

/** Séjours confirmés en cours ou à venir — avant, un voyageur en plein séjour lisait « Aucun bail ». */
const stays = computed(() => bookingsBlock.items.value
  .filter(b => ['ongoing', 'upcoming'].includes(bookingPhase(b)))
  .sort((a, b) => a.check_in.localeCompare(b.check_in)))
const stayCards = computed(() => stays.value.map(b => {
  const title = b.unit?.name ? displayName(b.unit.name) : 'Logement retiré de la plateforme'
  const cover = covers.cover(b.unit?.property_id, b.unit?.id)
  return { booking: b, title, place: housingPlaceLine(title, cover), photoUrl: cover === undefined ? undefined : cover?.photoUrl ?? null }
}))
watch(
  () => [...leasesBlock.leases.value.map(l => l.property?.id), ...stays.value.map(b => b.unit?.property_id)].join(),
  () => covers.load([...leasesBlock.leases.value.map(l => l.property?.id), ...stays.value.map(b => b.unit?.property_id)]),
  { immediate: true }
)

const housingLoading = computed(() => leasesBlock.state.value === 'loading' || bookingsBlock.state.value === 'loading')
const housingCount = computed(() => {
  const parts: string[] = []
  if (leaseCards.value.length) parts.push(`${leaseCards.value.length} ${leaseCards.value.length > 1 ? 'baux' : 'bail'}`)
  if (stays.value.length) parts.push(`${stays.value.length} séjour${stays.value.length > 1 ? 's' : ''}`)
  return parts.join(' · ')
})
const housingEmpty = computed(() => !housingLoading.value && leasesBlock.state.value !== 'error' && bookingsBlock.state.value !== 'error' && !leaseCards.value.length && !stays.value.length)

const hostBusyId = ref<string | null>(null)
const hostError = ref<{ id: string; text: string } | null>(null)
async function writeHost(b: BookingSummary) {
  if (!b.landlord_id) return
  hostBusyId.value = b.id
  hostError.value = null
  try {
    const conv = await messagingApi.openConversation(b.unit_id, b.landlord_id)
    await navigateTo({ path: '/locataire/messages', query: { conversation: conv.id } })
  } catch (e) {
    hostError.value = { id: b.id, text: e instanceof ApiRequestError ? errorText(e.mapped, "La conversation n'a pas pu être ouverte.") : "La conversation n'a pas pu être ouverte." }
  } finally {
    hostBusyId.value = null
  }
}

/* ---- Prochaines étapes (dérivées de baux + réservations + demandes + liste d'attente) ---- */
/* États des lieux à signer : un appel par bail en cours, et par séjour confirmé en cours ou à venir. */
const inventoriesApi = useInventoriesApi()
const inventorySteps = ref<ReturnType<typeof inventorySignSteps>>([])
const inventoriesFailed = ref(false)
async function loadInventorySteps() {
  inventoriesFailed.value = false
  const relevant = leasesBlock.leases.value.filter(l => ['awaiting_entry', 'active', 'notice', 'terminated'].includes(leasePhase(l)))
  const fail = () => { inventoriesFailed.value = true; return [] }
  const fromLeases = relevant.map(async l => (await inventoriesApi.fetchByLease(l.id).catch(fail)).map(inv => ({ inv, place: l.unit?.name ?? 'votre logement' })))
  const fromStays = stays.value.map(async b => (await inventoriesApi.fetchByBooking(b.id).catch(fail)).map(inv => ({ inv, place: b.unit?.name ?? 'votre séjour' })))
  const lists = await Promise.all([...fromLeases, ...fromStays])
  inventorySteps.value = inventorySignSteps(lists.flat())
}
watch(() => [leasesBlock.leases.value, stays.value.map(b => b.id).join()], loadInventorySteps, { immediate: true })

/*
 * L'échéance déjà affichée en carte « Prochain loyer » n'est pas répétée ici :
 * même montant, même date, même bouton deux fois sur l'écran. La liste garde
 * en revanche les loyers à venir des autres baux, et celui que la bannière de
 * retard empêche d'afficher en carte.
 */
const nextSteps = computed(() => {
  const shownInCard = upcomingInfo.value ? upcomingRentStepKey(upcomingInfo.value.invoice.id) : null
  return [...inventorySteps.value, ...buildNextSteps({
    leases: leasesBlock.leases.value,
    bookings: bookingsBlock.items.value,
    housingRequests: housingRequestsBlock.items.value,
    waitlist: waitlistBlock.items.value
  }).filter(s => s.key !== shownInCard)]
})
const nextStepsLoading = computed(() =>
  [leasesBlock.state.value, bookingsBlock.state.value, housingRequestsBlock.state.value, waitlistBlock.state.value].includes('loading')
)
const STEP_ICON: Record<DashboardStepKind, Component> = {
  sign: FileSignature,
  pay: WalletIcon,
  stay: BedDouble,
  waitlist: Home,
  request: Megaphone,
  inventory: ClipboardCheck
}

/** Sources en échec : une erreur ne se lit jamais « Rien à faire ». */
const failedSteps = computed(() => [
  leasesBlock.state.value === 'error' ? 'baux' : '',
  bookingsBlock.state.value === 'error' ? 'séjours' : '',
  housingRequestsBlock.state.value === 'error' ? 'demandes' : '',
  waitlistBlock.state.value === 'error' ? "liste d'attente" : '',
  inventoriesFailed.value ? 'états des lieux' : ''
].filter(Boolean))
function retrySteps() {
  if (leasesBlock.state.value === 'error') leasesBlock.reload()
  if (bookingsBlock.state.value === 'error') bookingsBlock.load()
  if (housingRequestsBlock.state.value === 'error') housingRequestsBlock.load()
  if (waitlistBlock.state.value === 'error') waitlistBlock.load()
  if (inventoriesFailed.value) loadInventorySteps()
}

/* ---- Activité récente (signalements + notifications fusionnés) ---- */
const activity = computed(() => buildActivityFeed(signalsBlock.items.value, notificationsBlock.items.value, localizeNotification))
const activityLoading = computed(() => signalsBlock.state.value === 'loading' || notificationsBlock.state.value === 'loading')
const failedActivity = computed(() => [
  signalsBlock.state.value === 'error' ? 'signalements' : '',
  notificationsBlock.state.value === 'error' ? 'notifications' : ''
].filter(Boolean))
function retryActivity() {
  if (signalsBlock.state.value === 'error') signalsBlock.load()
  if (notificationsBlock.state.value === 'error') notificationsBlock.load()
}

/**
 * Un seul bandeau d'erreur pour la page (audit « utilisateur le moins instruit », D7) : avant,
 * chaque bloc en échec affichait son propre encadré rouge, et une connexion faible en empilait
 * trois ou quatre. Les blocs gardent une ligne grise discrète ; « Réessayer » relance tout.
 */
const housingFailed = computed(() => leasesBlock.state.value === 'error' || bookingsBlock.state.value === 'error')

/**
 * Chiffres clés en tuiles pastel, en tête du tableau de bord (comme l'Aperçu pro). Rien d'inventé :
 * « … » pendant le chargement, « — » si la source a échoué. Le solde reste dans « Mon portefeuille »,
 * avec son bouton « Recharger », plutôt que d'apparaître deux fois.
 */
const unread = useUnreadMessages()
const statTiles = computed<{ key: string; label: string; value: string; hint?: string; icon: Component; tone: StatTileTone; to: string }[]>(() => {
  const housingTotal = leaseCards.value.length + stays.value.length
  const stepsUnknown = failedSteps.value.length > 0 && !nextSteps.value.length
  return [
    {
      key: 'logements',
      label: housingTotal > 1 ? 'Mes logements' : 'Mon logement',
      value: housingLoading.value ? '…' : housingFailed.value && !housingTotal ? '—' : String(housingTotal),
      hint: housingCount.value || (housingLoading.value || housingFailed.value ? undefined : 'Aucun bail ni séjour'),
      icon: Home,
      tone: 'sky',
      to: '/locataire/bail'
    },
    {
      key: 'a-faire',
      label: 'À faire',
      value: nextStepsLoading.value ? '…' : stepsUnknown ? '—' : String(nextSteps.value.length),
      hint: nextStepsLoading.value || stepsUnknown || nextSteps.value.length ? undefined : 'Tout est à jour',
      icon: ListChecks,
      tone: 'sun',
      to: '/locataire/demarches'
    },
    {
      key: 'messages',
      label: 'Messages non lus',
      value: String(unread.count.value),
      icon: MessageSquare,
      tone: 'clay',
      to: '/locataire/messages'
    }
  ]
})

const somethingFailed = computed(() => failedSteps.value.length > 0 || failedActivity.value.length > 0 || wallet.state.value === 'error')
function retryAll() {
  retrySteps()
  retryActivity()
  if (wallet.state.value === 'error') wallet.reload()
}
</script>

<!--
  Mise en page pilotée par la largeur réellement disponible (container queries
  sur la racine), pas par celle de l'écran : sur tablette, la barre latérale
  apparaît en paysage (lg) et disparaît en portrait, si bien que l'espace utile
  est presque le même (≈ 700 px) dans les deux sens.
  - < @xl (576 px)    : une colonne (téléphone) ;
  - @xl → @5xl        : tablette — logements en grille, wallet à l'horizontale,
                        prochaines étapes et activité côte à côte ;
  - ≥ @5xl (1024 px)  : bureau — logements | wallet, puis étapes | activité.
-->
<template>
  <div class="@container animate-[im-fade_.3s_ease_backwards]">
    <LayoutKycNotice space="locataire" />
    <LayoutGuideChecklist space="locataire" :steps="guideSteps" :ready="guideReady" />
    <FeedbackAlertBanner v-if="lateInfo" tone="danger" action-label="Payer maintenant" class="mb-5" @action="payLeaseInvoice(lateInfo)">
      {{ dashAlert }}
    </FeedbackAlertBanner>
    <!-- Loyer à venir sous 7 jours : rappelé avant qu'il ne passe en retard, avec le même parcours de paiement. -->
    <section v-else-if="upcomingInfo" class="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-card bg-white shadow-soft p-4">
      <div class="grid h-10 w-10 flex-none place-items-center rounded-md bg-warn-bg text-warn-fg"><CalendarClock class="h-[18px] w-[18px]" :stroke-width="1.9" /></div>
      <div class="min-w-0 flex-1 basis-[200px]">
        <p class="m-0 text-[15px] font-bold leading-snug">
          Prochain loyer : <span class="whitespace-nowrap font-mono">{{ formatFcfaShort(Number(upcomingInfo.invoice.amount)) }}</span>, le <span class="whitespace-nowrap">{{ formatDate(upcomingInfo.invoice.due_date) }}</span>
        </p>
        <p class="mb-0 mt-0.5 truncate text-[13px] text-[var(--text-faint)]">{{ [upcomingInfo.lease.unit?.name, upcomingInfo.lease.property?.name].filter(Boolean).join(' — ') || 'Votre logement' }}</p>
      </div>
      <CoreButton size="sm" class="w-full sm:w-auto" @click="payLeaseInvoice(upcomingInfo)">Payer</CoreButton>
    </section>
    <!-- « Réessayer » en lien, pas en bouton plein : le seul bouton plein de l'écran reste « Payer ». -->
    <FeedbackPartialError v-if="somethingFailed" class="mb-5" @retry="retryAll" />

    <!-- Deux tuiles par ligne sur téléphone (la dernière, seule, prend toute la largeur), trois dès 576 px. -->
    <div class="mb-4.5 grid grid-cols-2 gap-3 @xl:grid-cols-3 @xl:gap-4 @max-xl:[&>*:last-child:nth-child(odd)]:col-span-2">
      <DataStatTile v-for="t in statTiles" :key="t.key" :label="t.label" :value="t.value" :hint="t.hint" :icon="t.icon" :tone="t.tone" :to="t.to" />
    </div>

    <div class="grid grid-cols-1 gap-4.5 @5xl:grid-cols-[1.35fr_1fr]">
      <!-- @container : la grille des cartes suit la largeur du bloc (une colonne au téléphone, deux dès 512 px). -->
      <section class="@container rounded-card bg-white shadow-soft p-5.5">
        <div class="mb-4 flex items-baseline justify-between gap-3">
          <h2 class="m-0 text-[16px] font-bold">Mes logements</h2>
          <span v-if="housingCount" class="text-[13px] text-[var(--text-faint)]">{{ housingCount }}</span>
        </div>

        <div v-if="housingLoading" class="grid grid-cols-1 gap-3.5 @lg:grid-cols-2">
          <DataSkeletonCard v-for="i in 2" :key="i" :height="168" :lines="2" />
        </div>

        <template v-else>
          <p v-if="housingFailed && !leaseCards.length && !stays.length" class="m-0 text-[15px] text-[var(--text-muted)]">Pas disponible pour le moment.</p>

          <!-- Bouton secondaire : le seul bouton plein du tableau de bord reste « Payer ». -->
          <FeedbackEmptyState
            v-if="housingEmpty"
            compact
            :icon="Home"
            title="Aucun bail ni séjour pour l'instant"
            description="Un bail envoyé par un propriétaire ou un séjour confirmé apparaîtra ici."
            action-label="Trouver un logement"
            to="/recherche"
            action-tone="secondary"
          />

          <!-- Cartes à photo, comme sur la recherche : l'état est posé sur la photo, la carte entière ouvre le bail ou le séjour. -->
          <div v-else class="grid grid-cols-1 items-start gap-3.5 @lg:grid-cols-2">
            <DataHousingCard
              v-for="l in leaseCards"
              :key="l.id"
              :to="`/locataire/bail?lease=${l.id}`"
              :title="l.title"
              :place="l.place"
              :photo-url="l.photoUrl"
              :badge="l.statusLabel"
              :badge-tone="l.tone"
            >
              <span class="whitespace-nowrap font-mono text-[16px] font-bold text-green-900">{{ l.rentFmt }}<span class="font-body text-[13px] font-semibold text-[var(--text-faint)]"> / mois</span></span>
            </DataHousingCard>

            <DataHousingCard
              v-for="s in stayCards"
              :key="s.booking.id"
              :to="`/locataire/reservations?booking=${s.booking.id}`"
              :title="s.title"
              :place="s.place"
              :photo-url="s.photoUrl"
              :badge="PHASE_LABEL[bookingPhase(s.booking)]"
              :badge-tone="PHASE_TONE[bookingPhase(s.booking)]"
            >
              <span class="flex items-center gap-1.5 text-[15px] font-bold text-sand-900">
                <CalendarDays class="h-4 w-4 flex-none text-[var(--text-faint)]" :stroke-width="1.9" />
                <span class="whitespace-nowrap">{{ formatDate(s.booking.check_in) }} – {{ formatDate(s.booking.check_out) }}</span>
              </span>
              <template v-if="s.booking.landlord_id" #actions>
                <button type="button" class="inline-flex min-h-10 items-center gap-1.5 rounded-pill text-[14px] font-bold text-[var(--text-secondary)] hover:text-green-700 disabled:opacity-60" :disabled="hostBusyId === s.booking.id" @click="writeHost(s.booking)">
                  <MessageSquare class="h-4 w-4" :stroke-width="1.9" />{{ hostBusyId === s.booking.id ? 'Ouverture…' : 'Écrire au propriétaire' }}
                </button>
                <p v-if="hostError?.id === s.booking.id" class="m-0 w-full text-[14px] font-semibold text-danger-fg">{{ hostError.text }}</p>
              </template>
            </DataHousingCard>
          </div>
        </template>
      </section>

      <section class="rounded-card bg-white shadow-soft p-5.5">
        <div class="mb-4 flex items-baseline justify-between gap-3">
          <h2 class="m-0 text-[16px] font-bold">Mon portefeuille</h2>
          <NuxtLink to="/locataire/wallet" class="inline-flex items-center gap-1 text-[14px] font-bold text-green-700">Détail <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.9" /></NuxtLink>
        </div>
        <!--
          Un seul solde, sa répartition dessous, puis « Recharger ». Tablette : le wallet
          occupe toute la largeur — solde à gauche, bouton à droite (sinon un grand vide).
          Téléphone et bureau : une seule colonne.
        -->
        <div class="flex flex-col gap-3.5 @xl:flex-row @xl:items-end @xl:justify-between @xl:gap-5 @5xl:flex-col @5xl:items-stretch @5xl:gap-3.5">
          <div v-if="wallet.state.value === 'loading' || wallet.state.value === 'idle'" class="min-w-0 @xl:flex-1"><DataSkeletonCard :height="70" :lines="1" /></div>
          <!-- Un solde inconnu ne s'affiche jamais « 0 F ». -->
          <p v-else-if="wallet.state.value === 'error'" class="m-0 text-[15px] text-[var(--text-muted)] @xl:flex-1">Solde indisponible pour le moment.</p>
          <div v-else class="min-w-0 @xl:flex-1">
            <p class="m-0 font-mono text-[28px] font-bold leading-none tracking-[-.02em] text-green-900">{{ formatFcfaShort(walletSplit.total) }}</p>
            <p v-if="walletSplitLine" class="mb-0 mt-2 text-[14px] leading-[1.5] text-[var(--text-muted)]">{{ walletSplitLine }}</p>
          </div>
          <!-- Bouton secondaire : payer ne demande plus de recharger avant (le bouton « Payer » passe par Mobile Money). -->
          <button type="button" class="block min-h-12 w-full flex-none rounded-pill border border-[var(--border-default)] bg-white py-3 text-center text-[15px] font-bold text-sand-900 @xl:w-auto @xl:px-8 @5xl:w-full" @click="openPay('recharge')">Recharger</button>
        </div>
      </section>
    </div>

    <div class="mt-4.5 grid grid-cols-1 gap-4.5 @xl:grid-cols-2">
      <section class="rounded-card bg-white shadow-soft p-5.5">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="m-0 text-[16px] font-bold">Prochaines étapes</h2>
          <NuxtLink to="/locataire/demarches" class="inline-flex items-center gap-1 text-[14px] font-bold text-green-700">Mes démarches <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.9" aria-hidden="true" /></NuxtLink>
        </div>
        <div v-if="nextStepsLoading" class="flex flex-col gap-2 pt-2">
          <DataSkeletonCard v-for="i in 2" :key="i" :height="50" :lines="1" />
        </div>
        <template v-else>
          <p v-if="failedSteps.length && !nextSteps.length" class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Pas disponible pour le moment.</p>
          <!-- Le loyer rappelé en carte n'est pas listé ici : « Rien n'attend de votre part » le contredirait. -->
          <p v-if="!nextSteps.length && !failedSteps.length" class="mb-0 mt-3 flex items-center gap-2.5 rounded-md bg-ok-bg p-3.5 text-[15px] font-semibold text-green-900">
            {{ upcomingInfo ? "Rien d'autre n'attend de votre part que le prochain loyer, rappelé en haut de page." : "Rien n'attend de votre part : baux, séjours et demandes sont à jour." }}
          </p>
          <div v-for="n in nextSteps" :key="n.key" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0">
            <div class="grid h-9 w-9 flex-none place-items-center rounded-md" :class="n.kind === 'pay' ? 'bg-warn-bg text-warn-fg' : n.kind === 'stay' ? 'bg-info-bg text-info-fg' : 'bg-green-50 text-green-700'">
              <component :is="STEP_ICON[n.kind ?? 'sign']" class="h-[18px] w-[18px]" :stroke-width="1.9" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="m-0 line-clamp-2 text-[15px] font-bold leading-snug">{{ n.label }}</p>
              <p v-if="n.hint" class="mb-0 mt-0.5 truncate text-[13px] text-[var(--text-faint)]">{{ n.hint }}</p>
            </div>
            <NuxtLink :to="n.to" class="inline-flex min-h-9 flex-none items-center rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[13px] font-bold text-sand-900">{{ n.cta }}</NuxtLink>
          </div>
        </template>
      </section>
      <section class="rounded-card bg-white shadow-soft p-5.5">
        <h2 class="mb-2 mt-0 text-[16px] font-bold">Activité récente</h2>
        <div v-if="activityLoading" class="flex flex-col gap-2 pt-2">
          <DataSkeletonCard v-for="i in 3" :key="i" :height="30" :lines="1" />
        </div>
        <template v-else>
          <p v-if="failedActivity.length && !activity.length" class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Pas disponible pour le moment.</p>
          <p v-if="!activity.length && !failedActivity.length" class="mb-0 mt-3 text-[14px] text-[var(--text-muted)]">Aucune activité récente : vos notifications et signalements apparaîtront ici.</p>
          <div v-for="a in activity" :key="a.key" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0">
            <span class="h-2 w-2 flex-none rounded-pill" :class="a.dot" />
            <p class="m-0 line-clamp-2 min-w-0 flex-1 text-[15px] leading-snug">{{ a.label }}</p>
            <span class="flex-none whitespace-nowrap font-mono text-[13px] text-[var(--text-faint)]">{{ formatDate(a.date) }}</span>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>
