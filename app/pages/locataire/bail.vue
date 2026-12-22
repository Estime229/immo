<script setup lang="ts">
import { CircleCheck, ClipboardCheck, FileText, KeyRound, MessageSquare, X } from '@lucide/vue'
import type { AdvanceBufferStatus, InventoryDetail, PrepaidBufferStatus } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { LEASE_ENTRY_ANCHOR } from '~/utils/tenantLinks'
import {
  canTenantSign, cancelUnpaidState, entryBreakdown, invoiceView, leasePhase, leaseStepIndex, LEASE_PHASE_TONE,
  LEASE_STEPS, nextPayableInvoice, noticeDepartureDate, RENT_LABEL, sortInvoices, TENANT_LEASE_PHASE_LABEL
} from '~/utils/leases'
import { INVENTORY_STATUS_LABEL, INVENTORY_STATUS_TONE, pickInventory } from '~/utils/inventories'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const route = useRoute()
const router = useRouter()
const { activeLease, leases, state: leaseState, ensureLoaded, reload: reloadLeases, selectLease } = useTenantLeases()
const leasesApi = useLeasesApi()
const inventoriesApi = useInventoriesApi()
const messagingApi = useMessagingApi()
const wallet = useTenantWallet()
const doc = useOpenDocument()
const leaseModal = useLeaseModal()
const leaseFlash = useLeaseFlash()
const { openPay } = usePaymentModal()

/**
 * `?lease=` (notifications, tableau de bord) choisit le bail ; `?pay=` ouvre directement le paiement de
 * cette échéance ; `?sign=1` ouvre la signature ; l'ancre `#paiement-entree` amène au paiement de la
 * caution et de l'avance (liens de utils/tenantLinks). Suivis aussi quand on est déjà sur la page.
 */
async function applyQuery() {
  await ensureLoaded()
  const id = typeof route.query.lease === 'string' ? route.query.lease : null
  if (id && leases.value.some(l => l.id === id)) selectLease(id)
  const invoiceId = typeof route.query.pay === 'string' ? route.query.pay : null
  if (invoiceId && activeLease.value?.invoices?.some(i => i.id === invoiceId)) openPay('loyer', invoiceId)
  if (route.query.sign === '1') {
    if (activeLease.value && leasePhase(activeLease.value) === 'awaiting_tenant' && canTenantSign(activeLease.value)) leaseModal.value = 'signer-bail'
    // Retiré de l'adresse : fermer la fenêtre puis revenir ou recharger ne la rouvre pas.
    router.replace({ query: { ...route.query, sign: undefined }, hash: route.hash })
  }
  if (route.hash === `#${LEASE_ENTRY_ANCHOR}`) {
    await nextTick()
    document.getElementById(LEASE_ENTRY_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}
onMounted(async () => {
  await applyQuery()
  wallet.reload()
})
watch(() => [route.query.lease, route.query.pay, route.query.sign, route.hash], applyQuery)
onMounted(() => useLandlordBauxBadge().markAllSeen())

const phase = computed(() => (activeLease.value ? leasePhase(activeLease.value) : null))
const paidIn = computed(() => phase.value === 'active' || phase.value === 'notice' || phase.value === 'terminated')

function formatDate(iso: string | null | undefined) {
  if (!iso) return ''
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long', year: 'numeric' })
}
function shortDate(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'short', year: 'numeric' })
}
/** `unit`/`property` sont réellement `null` sur au moins un bail réel (Lot 37) — jamais supposés présents. */
function leaseLabel(l: { unit: { name: string } | null; property: { name: string } | null }) {
  return [l.unit?.name, l.property?.name].filter(Boolean).join(' — ') || 'Logement'
}
function landlordName() {
  const p = activeLease.value?.landlord
  return `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'votre propriétaire'
}

/* ---- Compte rendu de la dernière action (modales du bail, paiement d'entrée, préavis) ---- */
const flash = computed(() => (leaseFlash.value && leaseFlash.value.leaseId === activeLease.value?.id ? leaseFlash.value : null))
onBeforeUnmount(() => { leaseFlash.value = null })

/* ---- Caution et avance : portefeuille d'abord, Mobile Money pour le reste (#6) ---- */
const entry = computed(() => (activeLease.value ? entryBreakdown(activeLease.value) : null))
const graceEnd = computed(() => {
  const s = activeLease.value?.signed_at_tenant
  return s ? new Date(new Date(s).getTime() + 72 * 3600000).toISOString() : null
})
const canBeCancelled = computed(() => (activeLease.value ? cancelUnpaidState(activeLease.value)?.allowed ?? false : false))
/** Payé entièrement sur le portefeuille : le débit reste confirmé en ligne (avec Mobile Money, le code secret confirme). */
const confirmingEntry = ref(false)
/** Bail visé, figé au lancement : après rechargement, `activeLease` peut changer de phase. */
let entryLeaseId: string | null = null
const entryPay = reactive(useTenantPayFlow({
  total: () => entry.value?.total ?? 0,
  description: () => ['Caution et avance', activeLease.value?.unit?.name].filter(Boolean).join(' — '),
  settle: async () => {
    const lease = activeLease.value
    const total = entry.value?.total ?? 0
    if (!lease) throw new Error('Bail introuvable.')
    entryLeaseId = lease.id
    await leasesApi.payEntry(lease.id)
    await Promise.allSettled([reloadLeases(), wallet.reload()])
    announceEntryPaid(lease.id, total)
  },
  wasSettled: async () => {
    const total = entry.value?.total ?? 0
    await Promise.allSettled([reloadLeases(), wallet.reload()])
    const lease = leases.value.find(l => l.id === entryLeaseId)
    if (!lease || leasePhase(lease) === 'awaiting_entry') return false
    announceEntryPaid(lease.id, total)
    return true
  },
  failureText: "Le paiement de la caution et de l'avance a échoué."
}))
function announceEntryPaid(leaseId: string, total: number) {
  confirmingEntry.value = false
  leaseFlash.value = {
    leaseId,
    text: `Caution et avance payées : ${formatFcfa(total)}. Votre bail est actif.`,
    next: { label: "Prochaine étape : l'état des lieux d'entrée", to: `/locataire/edl?lease=${leaseId}` }
  }
}
function startEntryPayment() {
  if (entryPay.needsMomo) entryPay.start()
  else confirmingEntry.value = true
}
const entryMomoArrived = computed(() => entryPay.momo.step === 'done')

/* ---- Tampons d'avance et prépayé (alimentés par le paiement d'entrée) ---- */
const advanceBuffer = ref<AdvanceBufferStatus | null>(null)
const prepaidBuffer = ref<PrepaidBufferStatus | null>(null)
const buffersState = ref<'idle' | 'loading' | 'error' | 'ready'>('idle')
async function loadBuffers() {
  const id = activeLease.value?.id
  advanceBuffer.value = null
  prepaidBuffer.value = null
  if (!id || !paidIn.value || phase.value === 'terminated') {
    buffersState.value = 'idle'
    return
  }
  buffersState.value = 'loading'
  try {
    const [adv, pre] = await Promise.all([leasesApi.fetchAdvanceBuffer(id), leasesApi.fetchPrepaidBuffer(id)])
    if (activeLease.value?.id !== id) return
    advanceBuffer.value = adv.advance_target > 0 ? adv : null
    prepaidBuffer.value = pre.prepaid_target > 0 ? pre : null
    buffersState.value = 'ready'
  } catch {
    if (activeLease.value?.id === id) buffersState.value = 'error'
  }
}
watch(() => [activeLease.value?.id, phase.value], loadBuffers, { immediate: true })
/** Retour de la modale « Alimenter » (montée dans la mise en page) : tampons et tirelire relus. */
watch(leaseModal, (v, old) => {
  if (!v && old?.startsWith('alimenter')) {
    loadBuffers()
    wallet.reload()
  }
})
const buffers = computed(() => {
  const out: { key: string; label: string; balance: number; target: number; hint: string; modal: 'alimenter-avance' | 'alimenter-prepaye' }[] = []
  if (advanceBuffer.value) out.push({ key: 'avance', label: 'Avance sur loyer', balance: Number(advanceBuffer.value.advance_balance), target: Number(advanceBuffer.value.advance_target), hint: 'Couvre automatiquement une échéance manquée.', modal: 'alimenter-avance' })
  if (prepaidBuffer.value) out.push({ key: 'prepaye', label: 'Loyers payés d\'avance', balance: Number(prepaidBuffer.value.prepaid_balance), target: Number(prepaidBuffer.value.prepaid_target), hint: 'Consommés en priorité sur vos prochaines échéances.', modal: 'alimenter-prepaye' })
  return out
})
function pct(balance: number, target: number) {
  return target > 0 ? `${Math.min(100, Math.round((balance / target) * 100))}%` : '0%'
}

/* ---- Prélèvement automatique ---- */
const autoDebitLoading = ref(false)
const autoDebitError = ref('')
async function toggleAutoDebit(enabled: boolean) {
  if (!activeLease.value) return
  autoDebitLoading.value = true
  autoDebitError.value = ''
  try {
    await leasesApi.setAutoDebit(activeLease.value.id, enabled)
    await reloadLeases()
  } catch (e) {
    autoDebitError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le réglage n'a pas pu être enregistré.") : "Le réglage n'a pas pu être enregistré."
  } finally {
    autoDebitLoading.value = false
  }
}

/* ---- Échéancier ---- */
const invoices = computed(() => sortInvoices(activeLease.value?.invoices).reverse())
const nextDue = computed(() => nextPayableInvoice(activeLease.value?.invoices))

/* ---- Documents ---- */
const docError = ref('')
async function previewContract() {
  if (!activeLease.value) return
  const url = `/leases/${activeLease.value.id}/pdf`
  docError.value = (await doc.open('contract', url, url)) ?? ''
}
async function downloadQuittance(invoiceId: string) {
  docError.value = (await doc.open(invoiceId, `/leases/invoice/${invoiceId}/pdf`)) ?? ''
}

/* ---- États des lieux de ce bail ---- */
const inventories = ref<InventoryDetail[]>([])
const inventoriesState = ref<'loading' | 'error' | 'ready'>('loading')
async function loadInventories() {
  const id = activeLease.value?.id
  inventories.value = []
  if (!id) return
  inventoriesState.value = 'loading'
  try {
    const list = await inventoriesApi.fetchByLease(id)
    // Réponse d'un bail qu'on a quitté entre-temps (`?lease=` change le bail juste après le montage) : ignorée.
    if (activeLease.value?.id === id) {
      inventories.value = list
      inventoriesState.value = 'ready'
    }
  } catch {
    if (activeLease.value?.id === id) inventoriesState.value = 'error'
  }
}
watch(() => activeLease.value?.id, loadInventories, { immediate: true })

/* Blocs secondaires du bail : un seul bandeau d'erreur pour eux (audit D7), un seul « Réessayer ». */
const secondaryFailed = computed(() => buffersState.value === 'error' || inventoriesState.value === 'error' || wallet.state.value === 'error')
function retrySecondary() {
  if (buffersState.value === 'error') loadBuffers()
  if (inventoriesState.value === 'error') loadInventories()
  if (wallet.state.value === 'error') wallet.reload()
}
const entryInventory = computed(() => pickInventory(inventories.value, 'entry'))
const exitInventory = computed(() => pickInventory(inventories.value, 'exit'))

/* ---- Fin de bail ---- */
const departure = computed(() => (activeLease.value ? noticeDepartureDate(activeLease.value) : null))

/**
 * Bail actif, en préavis ou terminé : le stepper n'avait plus rien à montrer
 * (tout coché) et repoussait l'échéance sous la ligne de flottaison sur mobile.
 * Une ligne le remplace ; il reste complet tant que le bail se prépare.
 */
const progressLine = computed(() => {
  const l = activeLease.value
  if (!l || !paidIn.value) return ''
  if (phase.value === 'terminated') return l.end_date ? `Bail terminé le ${formatDate(l.end_date)}.` : 'Bail terminé.'
  const entry = l.entry_paid_at ? ` le ${formatDate(l.entry_paid_at)}` : ''
  if (phase.value === 'notice') return `Bail signé, caution et avance payées${entry} · préavis donné${departure.value ? `, départ prévu le ${formatDate(departure.value)}` : ''}.`
  return `Bail signé, caution et avance payées${entry} : votre bail est actif.`
})
const confirmingCancelNotice = ref(false)
const cancelNoticeLoading = ref(false)
const cancelNoticeError = ref('')
async function cancelNotice() {
  const lease = activeLease.value
  if (!lease) return
  cancelNoticeLoading.value = true
  cancelNoticeError.value = ''
  try {
    await leasesApi.cancelNotice(lease.id)
    await reloadLeases()
    confirmingCancelNotice.value = false
    leaseFlash.value = { leaseId: lease.id, text: 'Préavis annulé : votre bail se poursuit. Votre propriétaire en a reçu la notification.' }
  } catch (e) {
    cancelNoticeError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le préavis n'a pas pu être annulé.") : "Le préavis n'a pas pu être annulé."
  } finally {
    cancelNoticeLoading.value = false
  }
}

/* ---- Refuser un bail reçu, avant de le signer ---- */
const confirmingDecline = ref(false)
const declineLoading = ref(false)
const declineError = ref('')
async function declineLease() {
  const lease = activeLease.value
  if (!lease) return
  declineLoading.value = true
  declineError.value = ''
  try {
    await leasesApi.withdraw(lease.id)
    await reloadLeases()
    confirmingDecline.value = false
    leaseFlash.value = { leaseId: lease.id, text: 'Bail refusé : le propriétaire est prévenu. Vous n\'avez rien à payer.' }
  } catch (e) {
    declineError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le bail n'a pas pu être refusé.") : "Le bail n'a pas pu être refusé."
  } finally {
    declineLoading.value = false
  }
}
watch(() => activeLease.value?.id, () => { confirmingDecline.value = false; declineError.value = '' })

/* ---- Écrire au propriétaire ---- */
const writing = ref(false)
const writeError = ref('')
async function writeLandlord() {
  const l = activeLease.value
  const landlordId = l?.landlord_id ?? l?.landlord?.id
  if (!l?.unit?.id || !landlordId) return
  writing.value = true
  writeError.value = ''
  try {
    const conv = await messagingApi.openConversation(l.unit.id, landlordId)
    await navigateTo({ path: '/locataire/messages', query: { conversation: conv.id } })
  } catch (e) {
    writeError.value = e instanceof ApiRequestError ? errorText(e.mapped, "La conversation n'a pas pu être ouverte.") : "La conversation n'a pas pu être ouverte."
  } finally {
    writing.value = false
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="leaseState === 'loading' || leaseState === 'idle'" class="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div class="flex flex-col gap-4.5">
        <DataSkeletonCard :height="110" :lines="0" />
        <DataSkeletonCard :height="220" :lines="0" />
      </div>
      <DataSkeletonCard :height="240" :lines="0" />
    </div>

    <FeedbackAlertBanner v-else-if="leaseState === 'error'" tone="danger">
      Impossible de charger votre bail pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="reloadLeases">Réessayer</button>
    </FeedbackAlertBanner>

    <!-- Un seul bouton (audit Airbnb, D6) : les candidatures en cours restent dans « Mes démarches ». -->
    <FeedbackEmptyState
      v-else-if="leaseState === 'empty' || !activeLease || !phase"
      :icon="KeyRound"
      title="Aucun bail pour l'instant"
      description="Quand un propriétaire retiendra votre candidature et vous enverra un bail, vous le lirez et le signerez ici."
      action-label="Trouver un logement"
      to="/recherche"
      suggest
    />

    <template v-else>
      <!-- Un seul bandeau pour les blocs secondaires en échec (avance, états des lieux, solde) ; « Réessayer » les relance tous. -->
      <FeedbackPartialError v-if="secondaryFailed" class="mb-4.5" @retry="retrySecondary" />
      <div class="mb-4.5 flex flex-wrap items-center gap-3.5">
        <div class="grid h-[52px] w-[52px] flex-none place-items-center rounded-md bg-green-50 text-green-700"><KeyRound class="h-[22px] w-[22px]" :stroke-width="1.9" /></div>
        <div class="min-w-0 flex-1 basis-[200px]">
          <p class="m-0 text-[17px] font-bold tracking-[-.015em]">{{ leaseLabel(activeLease) }}</p>
          <p class="mb-0 mt-[3px] text-[14px] text-[var(--text-muted)]">
            Avec {{ landlordName() }} · <span class="font-mono">{{ shortDate(activeLease.start_date) }} – {{ activeLease.end_date ? shortDate(activeLease.end_date) : 'sans date de fin' }}</span>
          </p>
        </div>
        <CoreBadge :tone="LEASE_PHASE_TONE[phase]">{{ TENANT_LEASE_PHASE_LABEL[phase] }}</CoreBadge>
      </div>

      <div v-if="flash" class="mb-4.5 flex items-start gap-3 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">
        <p class="m-0 flex-1">
          {{ flash.text }}
          <NuxtLink v-if="flash.next" :to="flash.next.to" class="ml-1 font-bold underline">{{ flash.next.label }}</NuxtLink>
        </p>
        <button type="button" aria-label="Masquer" class="flex-none text-green-900/70 hover:text-green-900" @click="leaseFlash = null"><X class="h-4 w-4" :stroke-width="1.9" /></button>
      </div>

      <!--
        Prochaine échéance juste sous l'en-tête, sur toute la largeur : c'est l'action du mois.
        Elle était au 6e rang sur mobile (fin du panneau latéral, sous tout le contenu).
      -->
      <section
        v-if="(phase === 'active' || phase === 'notice') && nextDue"
        class="mb-4.5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-white p-4.5"
        :class="invoiceView(nextDue).tone === 'danger' ? 'border-danger-border' : 'border-[var(--border-subtle)]'"
      >
        <div class="min-w-0 flex-1">
          <h2 class="m-0 text-[13px] font-bold uppercase tracking-label text-[var(--text-faint)]">Prochaine échéance</h2>
          <div class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span class="whitespace-nowrap font-mono text-xl font-bold tracking-[-.02em] text-green-900">{{ formatFcfa(Number(nextDue.amount)) }}</span>
            <span class="whitespace-nowrap text-[14px] text-[var(--text-muted)]">due le <span class="font-mono">{{ shortDate(nextDue.due_date) }}</span></span>
            <CoreBadge :tone="invoiceView(nextDue).tone">{{ invoiceView(nextDue).label }}</CoreBadge>
          </div>
        </div>
        <CoreButton class="w-full sm:w-auto" :tone="invoiceView(nextDue).tone === 'danger' ? 'danger' : 'primary'" @click="openPay('loyer', nextDue.id)">Payer cette échéance</CoreButton>
      </section>

      <div class="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <!-- Contenu -->
        <div class="flex min-w-0 flex-col gap-4.5">
          <!-- Parcours terminé (actif, préavis, terminé) : une ligne au lieu du stepper tout coché. -->
          <p v-if="paidIn" class="m-0 flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 text-[14px] leading-[1.5] text-[var(--text-secondary)]">
            <CircleCheck class="mt-px h-4 w-4 flex-none text-green-600" :stroke-width="1.9" aria-hidden="true" />
            <span class="min-w-0">{{ progressLine }}</span>
          </p>
          <section v-else class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="mb-4 mt-0 text-[16px] font-bold">Avancement</h2>
            <div v-if="phase !== 'cancelled_unpaid' && phase !== 'withdrawn'" class="overflow-x-auto pb-1">
              <FeedbackStepper :steps="LEASE_STEPS" :current="leaseStepIndex(phase)" class="min-w-[520px]" />
            </div>
            <p v-if="phase === 'draft'" class="mb-0 mt-4 text-[15px] leading-[1.55] text-[var(--text-muted)]">{{ landlordName() }} prépare ce bail. Vous pourrez le lire et le signer dès qu'il vous l'aura envoyé.</p>
            <p v-else-if="phase === 'withdrawn'" class="m-0 text-[15px] leading-[1.55] text-[var(--text-muted)]">Ce bail a été annulé avant votre signature. Vous n'avez rien à payer.</p>
            <p v-else-if="phase === 'cancelled_unpaid'" class="m-0 text-[15px] leading-[1.55] text-[var(--text-muted)]">Ce bail a été annulé par le propriétaire : la caution et l'avance n'ont pas été payées dans les 72 heures suivant votre signature.</p>
            <p v-else-if="phase === 'inconsistent'" class="mb-0 mt-4 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg">
              Ce bail est dans un état incohérent (caution et avance payées mais bail non actif). Signalez-le au support pour qu'il soit rétabli.
            </p>
          </section>

          <section class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="mb-4 mt-0 text-[16px] font-bold">Où est mon argent</h2>
            <div class="grid grid-cols-2 gap-3">
              <div class="rounded-2xl bg-tile-sand p-4">
                <p class="m-0 truncate font-mono text-xl font-extrabold tracking-[-.02em] text-[var(--text-primary)]">{{ formatFcfaShort(Number(activeLease.signed_rent)) }}</p>
                <p class="mb-0 mt-1.5 text-[13px] text-tile-sand-ink">{{ RENT_LABEL[activeLease.billing_frequency ?? 'monthly'] }}</p>
              </div>
              <div class="rounded-2xl bg-tile-clay p-4">
                <p class="m-0 truncate font-mono text-xl font-extrabold tracking-[-.02em] text-tile-clay-ink">{{ formatFcfaShort(Number(activeLease.deposit_amount)) }}</p>
                <p class="mb-0 mt-1.5 text-[13px] text-tile-clay-ink">{{ paidIn ? 'Caution gardée par Ekaaro' : 'Caution prévue' }}</p>
              </div>
            </div>
            <p class="mb-0 mt-3 text-[13px] leading-[1.55] text-[var(--text-faint)]">
              La caution est versée à Ekaaro, pas au propriétaire : ni lui ni vous ne pouvez y toucher pendant le bail. Sa restitution en fin de bail n'est pas encore gérée dans l'application.
            </p>

            <div v-if="buffersState === 'loading'" class="mt-4"><DataSkeletonCard :height="90" :lines="0" /></div>
            <p v-else-if="buffersState === 'error'" class="mb-0 mt-4 text-[15px] text-[var(--text-muted)]">Avance et loyers payés d'avance : pas disponibles pour le moment.</p>
            <template v-else-if="buffersState === 'ready'">
              <div v-for="b in buffers" :key="b.key" class="mt-3.5 border-t border-sand-200 pt-3.5">
                <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p class="m-0 text-[15px] font-bold">{{ b.label }}</p>
                  <p class="m-0 font-mono text-[14px] font-bold">{{ formatFcfaShort(b.balance) }} / {{ formatFcfaShort(b.target) }}</p>
                </div>
                <div class="mt-2 h-2 overflow-hidden rounded-pill bg-sand-200">
                  <div class="h-full rounded-pill bg-green-600" :style="{ width: pct(b.balance, b.target) }" />
                </div>
                <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p class="m-0 text-[13px] text-[var(--text-faint)]">{{ b.hint }}<template v-if="b.target > b.balance"> Il manque <span class="font-mono">{{ formatFcfa(b.target - b.balance) }}</span>.</template></p>
                  <CoreButton v-if="b.target > b.balance" size="sm" tone="secondary" @click="leaseModal = b.modal">Alimenter</CoreButton>
                </div>
              </div>
            </template>

            <div v-if="phase === 'active' || phase === 'notice'" class="mt-4 border-t border-sand-200 pt-4">
              <FormsToggle
                :class="autoDebitLoading ? 'pointer-events-none opacity-60' : ''"
                :model-value="activeLease.auto_debit_enabled"
                label="Prélèvement automatique"
                hint="Le loyer est prélevé sur la part réservée au logement à chaque échéance"
                @update:model-value="toggleAutoDebit"
              />
              <p v-if="autoDebitError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ autoDebitError }}</p>
            </div>
          </section>

          <section class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="mb-2 mt-0 text-[16px] font-bold">Échéancier</h2>
            <p v-if="!invoices.length" class="mb-0 mt-2 text-[14px] text-[var(--text-muted)]">
              {{ paidIn ? 'Aucune échéance pour l\'instant : la première est émise à la date de début du bail.' : 'Les échéances apparaîtront une fois le bail actif.' }}
            </p>
            <div v-for="inv in invoices" :key="inv.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-sand-200 py-3 last:border-b-0">
              <div class="min-w-0 flex-1 basis-[200px]">
                <p class="m-0 text-[15px] font-bold">Échéance du <span class="font-mono font-semibold">{{ shortDate(inv.due_date) }}</span></p>
                <p class="mb-0 mt-0.5 font-mono text-[13px] text-[var(--text-faint)]">{{ formatFcfa(Number(inv.amount)) }}</p>
              </div>
              <CoreBadge :tone="invoiceView(inv).tone">{{ invoiceView(inv).label }}</CoreBadge>
              <!-- Rouge seulement pour une échéance en retard ; à payer mais pas encore échue : bouton neutre. -->
              <CoreButton v-if="invoiceView(inv).payable" size="sm" :tone="invoiceView(inv).tone === 'danger' ? 'danger' : 'secondary'" @click="openPay('loyer', inv.id)">Payer</CoreButton>
              <CoreButton v-else-if="inv.status === 'paid'" size="sm" tone="ghost" :disabled="doc.loadingKey.value === inv.id" @click="downloadQuittance(inv.id)">{{ doc.loadingKey.value === inv.id ? '…' : 'Quittance' }}</CoreButton>
            </div>
          </section>

          <section class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="mb-2 mt-0 text-[16px] font-bold">Documents</h2>
            <div class="flex items-center gap-3 border-b border-sand-200 py-3">
              <div class="grid h-9 w-9 flex-none place-items-center rounded-md bg-sand-200 text-[var(--text-secondary)]"><FileText class="h-4 w-4" :stroke-width="1.9" /></div>
              <div class="min-w-0 flex-1">
                <p class="m-0 text-[15px] font-bold">Contrat de bail</p>
                <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">PDF · {{ activeLease.unit?.name ?? 'Logement' }}</p>
              </div>
              <CoreButton size="sm" tone="secondary" :disabled="doc.loadingKey.value === 'contract'" @click="previewContract">{{ doc.loadingKey.value === 'contract' ? 'Génération…' : 'Ouvrir' }}</CoreButton>
            </div>
            <div class="flex items-center gap-3 py-3">
              <div class="grid h-9 w-9 flex-none place-items-center rounded-md bg-sand-200 text-[var(--text-secondary)]"><ClipboardCheck class="h-4 w-4" :stroke-width="1.9" /></div>
              <div class="min-w-0 flex-1">
                <p class="m-0 text-[15px] font-bold">États des lieux</p>
                <p v-if="inventoriesState === 'loading'" class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">Chargement…</p>
                <p v-else-if="inventoriesState === 'error'" class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">Pas disponibles pour le moment.</p>
                <p v-else class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">
                  Entrée : {{ entryInventory ? INVENTORY_STATUS_LABEL[entryInventory.status] : 'pas encore préparé' }}<template v-if="exitInventory"> · Sortie : {{ INVENTORY_STATUS_LABEL[exitInventory.status] }}</template>
                </p>
              </div>
              <CoreBadge v-if="entryInventory?.status === 'pending_signature' && !entryInventory.tenant_signature" :tone="INVENTORY_STATUS_TONE.pending_signature">À signer</CoreBadge>
              <NuxtLink :to="`/locataire/edl?lease=${activeLease.id}`" class="rounded-pill border border-[var(--border-default)] bg-white px-4 py-[9px] text-[14px] font-bold text-sand-900">Voir</NuxtLink>
            </div>
            <p v-if="docError" class="mb-0 mt-1 text-[14px] font-semibold text-danger-fg">{{ docError }}</p>
          </section>
        </div>

        <!-- Panneau d'actions : l'étape en cours, puis la fin de bail et le contact. -->
        <!-- Bail à signer : sur téléphone, la signature passe avant le reste de la page. -->
        <aside :class="phase === 'awaiting_tenant' ? 'max-lg:order-first' : ''" class="flex flex-col gap-4.5 lg:sticky lg:top-[94px] lg:self-start">
          <section v-if="phase === 'awaiting_tenant'" class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="m-0 text-[16px] font-bold">Votre signature</h2>
            <template v-if="canTenantSign(activeLease)">
              <p class="mb-4 mt-1.5 text-[15px] leading-[1.55] text-[var(--text-muted)]">{{ landlordName() }} a signé. Lisez le contrat et signez-le à votre tour.</p>
              <CoreButton full-width @click="leaseModal = 'signer-bail'">Lire et signer</CoreButton>
              <div class="mt-2.5 text-center">
                <CoreInlineConfirm
                  v-if="confirmingDecline"
                  tone="danger"
                  :message="`Refuser ce bail ? Vous ne pourrez plus le signer et ${landlordName()} en sera prévenu. Vous n'avez rien à payer.`"
                  confirm-label="Refuser le bail"
                  cancel-label="Garder"
                  :loading="declineLoading"
                  @confirm="declineLease"
                  @cancel="confirmingDecline = false"
                />
                <button v-else type="button" class="inline-flex min-h-11 items-center text-[15px] font-bold text-danger-fg" @click="confirmingDecline = true">Refuser ce bail</button>
                <p v-if="declineError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">{{ declineError }}</p>
              </div>
            </template>
            <p v-else class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-[var(--text-muted)]">Votre signature est enregistrée.</p>
          </section>

          <section v-else-if="phase === 'awaiting_entry' && entry" :id="LEASE_ENTRY_ANCHOR" class="scroll-mt-28 rounded-2xl border border-[var(--border-escrow)] bg-white p-5.5">
            <h2 class="m-0 text-[16px] font-bold">Caution et avance</h2>
            <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-[var(--text-muted)]">Dernière étape : le bail devient actif dès ce paiement.</p>
            <div class="mt-3.5 rounded-md border border-[var(--border-subtle)] px-4 py-3">
              <DataMoneyLine label="Caution" :value="formatFcfa(entry.deposit)" />
              <DataMoneyLine v-if="entry.advance" label="Avance sur loyer" :value="formatFcfa(entry.advance)" />
              <DataMoneyLine v-if="entry.prepaid" label="Loyers payés d'avance" :value="formatFcfa(entry.prepaid)" />
              <DataMoneyLine label="Total" :value="formatFcfa(entry.total)" total />
            </div>
            <template v-if="entryPay.step === 'form'">
              <p v-if="wallet.state.value === 'error'" class="mb-0 mt-2.5 text-[14px] text-[var(--text-muted)]">Solde indisponible pour le moment.</p>
              <WalletInconsistencyNote compact />
              <template v-if="entryPay.walletReady">
                <p v-if="!entryPay.needsMomo" class="mb-0 mt-3 text-[15px] leading-[1.55] text-[var(--text-muted)]">
                  Pris sur votre portefeuille Ekaaro : il vous restera <span class="font-mono font-bold text-[var(--text-primary)]">{{ formatFcfa(wallet.spendable.value - entry.total) }}</span>.
                </p>
                <template v-else>
                  <p v-if="entryPay.split.fromWallet > 0" class="mb-0 mt-3 rounded-md border border-info-border bg-info-bg px-3.5 py-2.5 text-[15px] leading-[1.5] text-info-fg-deep">
                    <span class="font-mono font-bold">{{ formatFcfa(entryPay.split.fromWallet) }}</span> déjà sur votre portefeuille Ekaaro sont utilisés. Reste à payer : <span class="font-mono font-bold">{{ formatFcfa(entryPay.split.toCharge) }}</span>.
                  </p>
                  <WalletMomoPicker
                    v-model:gateway-id="entryPay.momo.selectedGatewayId"
                    v-model:phone="entryPay.momo.phone"
                    class="mt-4"
                    :gateways="entryPay.momo.gateways"
                    :state="entryPay.momo.gatewaysState"
                    :needs-phone="entryPay.momo.needsPhone"
                    @reload="entryPay.momo.loadGateways()"
                  />
                  <p v-if="entryPay.split.leftOver > 0" class="mb-0 mt-3 text-[14px] text-[var(--text-muted)]">Le minimum Mobile Money est de 500 FCFA : les <span class="font-mono">{{ formatFcfa(entryPay.split.leftOver) }}</span> en plus restent sur votre portefeuille.</p>
                  <p v-if="entryPay.shownMomoError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ entryPay.shownMomoError }}</p>
                </template>
              </template>
              <p v-if="graceEnd" class="mb-0 mt-3 text-[14px] leading-[1.5]" :class="canBeCancelled ? 'font-semibold text-danger-fg' : 'text-[var(--text-muted)]'">
                {{ canBeCancelled ? `Le délai de 72 h est passé : ${landlordName()} peut désormais annuler ce bail.` : `Payez avant le ${formatDate(graceEnd)} à ${new Date(graceEnd).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : passé ce délai, le propriétaire pourra annuler le bail.` }}
              </p>
              <CoreInlineConfirm
                v-if="confirmingEntry"
                class="mt-3.5"
                :message="`Payer ${formatFcfa(entry.total)} avec votre portefeuille Ekaaro ?`"
                confirm-label="Payer"
                :loading="entryPay.step !== 'form'"
                @confirm="entryPay.start()"
                @cancel="confirmingEntry = false"
              />
              <CoreButton v-else class="mt-3.5" full-width :disabled="!entryPay.canPay" @click="startEntryPayment">
                {{ entryPay.ctaLabel }}
              </CoreButton>
            </template>

            <template v-else-if="entryPay.step === 'momo'">
              <WalletMomoWaiting
                class="mt-4"
                :step="entryPay.momo.step"
                :result="entryPay.momo.result"
                :amount="entryPay.momo.amount"
                :error-message="entryPay.momo.errorMessage"
                :popup-blocked="entryPay.momo.popupBlocked"
                :checking="entryPay.momo.checking"
                @check-again="entryPay.checkAgain()"
              />
              <CoreButton v-if="entryPay.momo.step === 'error'" class="mt-3.5" tone="secondary" full-width @click="entryPay.backToForm()">Choisir à nouveau</CoreButton>
            </template>

            <div v-else-if="entryPay.step === 'settling'" class="mt-4 py-1 text-center">
              <div class="mx-auto h-12 w-12 animate-[im-spin_.9s_linear_infinite] rounded-pill border-[3px] border-green-100" style="border-top-color: var(--color-green-600)" />
              <p class="mb-0 mt-3 text-[16px] font-bold">{{ entryMomoArrived ? 'Paiement reçu, activation du bail…' : 'Paiement en cours…' }}</p>
            </div>

            <div v-else-if="entryPay.step === 'settle-failed'" class="mt-4">
              <p v-if="entryMomoArrived" class="m-0 text-[15px] leading-[1.6] text-[var(--text-muted)]">Votre paiement Mobile Money est bien arrivé sur votre portefeuille Ekaaro. Ne repayez pas : appuyez sur «&nbsp;Réessayer&nbsp;», l'argent déjà reçu servira.</p>
              <p class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ entryPay.error }}</p>
              <CoreButton class="mt-3.5" full-width @click="entryPay.settleNow()">Réessayer</CoreButton>
            </div>
          </section>

          <!-- « Prochaine échéance » : remontée sous l'en-tête, voir plus haut. -->

          <section v-if="phase === 'active' || phase === 'notice'" class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="m-0 text-[16px] font-bold">Fin de bail</h2>
            <template v-if="phase === 'active'">
              <p class="mb-3.5 mt-1.5 text-[14px] leading-[1.55] text-[var(--text-muted)]">
                Préavis prévu au bail : <strong>{{ activeLease.notice_period ?? 3 }} mois</strong>. Le donner ne met pas fin au bail immédiatement.
              </p>
              <CoreButton size="sm" tone="secondary" @click="leaseModal = 'preavis'">Donner mon préavis</CoreButton>
            </template>
            <template v-else>
              <p class="mb-3.5 mt-1.5 text-[14px] leading-[1.55] text-[var(--text-muted)]">
                Préavis donné le {{ formatDate(activeLease.renewal_intent_date) }} : départ prévu le <strong>{{ formatDate(departure) }}</strong>. Les loyers restent dus jusque-là ; convenez de l'état des lieux de sortie avec {{ landlordName() }}.
              </p>
              <CoreInlineConfirm
                v-if="confirmingCancelNotice"
                :message="`Annuler votre préavis ? Le bail se poursuit sans date de départ et ${landlordName()} en reçoit la notification.`"
                confirm-label="Annuler le préavis"
                cancel-label="Garder"
                :loading="cancelNoticeLoading"
                @confirm="cancelNotice"
                @cancel="confirmingCancelNotice = false"
              />
              <CoreButton v-else size="sm" tone="secondary" @click="confirmingCancelNotice = true">Annuler mon préavis</CoreButton>
              <p v-if="cancelNoticeError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ cancelNoticeError }}</p>
            </template>
          </section>

          <section v-if="phase !== 'cancelled_unpaid' && phase !== 'withdrawn' && phase !== 'draft'" class="rounded-card bg-white shadow-soft p-5.5">
            <h2 class="m-0 text-[16px] font-bold">{{ landlordName() }}</h2>
            <p class="mb-3.5 mt-1 text-[13px] text-[var(--text-faint)]">Propriétaire</p>
            <CoreButton size="sm" tone="secondary" :disabled="writing || !activeLease.unit?.id" @click="writeLandlord">
              <span class="inline-flex items-center gap-1.5"><MessageSquare class="h-4 w-4" :stroke-width="1.9" />{{ writing ? 'Ouverture…' : 'Écrire au propriétaire' }}</span>
            </CoreButton>
            <p v-if="writeError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ writeError }}</p>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
