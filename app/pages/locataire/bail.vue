<script setup lang="ts">
import { ClipboardCheck, DoorOpen, FileText, KeyRound, LogOut, MessageCircle, Undo2, X } from '@lucide/vue'
import type { AdvanceBufferStatus, InventoryDetail, PrepaidBufferStatus } from '~/types/tenant'
import type { Deposit } from '~/types/deposit'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { LEASE_ENTRY_ANCHOR } from '~/utils/tenantLinks'
import {
  canTenantSign, entryBreakdown, invoiceView, leasePhase, leaseStepIndex, LEASE_PHASE_TONE,
  LEASE_STEPS, nextPayableInvoice, noticeDepartureDate, RENT_LABEL, TENANT_LEASE_PHASE_LABEL
} from '~/utils/leases'
import { lateInvoices, tenantInvoices, tenantLeaseView } from '~/utils/tenantLease'
import { awaitingMySignature, INVENTORY_STATUS_LABEL, pickInventory } from '~/utils/inventories'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const route = useRoute()
const router = useRouter()
const { activeLease, leases, state: leaseState, ensureLoaded, reload: reloadLeases, selectLease } = useTenantLeases()
const leasesApi = useLeasesApi()
const inventoriesApi = useInventoriesApi()
const messagingApi = useMessagingApi()
const doc = useOpenDocument()
const leaseModal = useLeaseModal()
const leaseFlash = useLeaseFlash()
const { openPay } = usePaymentModal()

/**
 * `?lease=` (notifications, tableau de bord) choisit le bail ; `?pay=` ouvre directement le paiement de
 * cette échéance ; `?sign=1` ouvre la signature ; l'ancre `#paiement-entree` ouvre le paiement de la
 * caution et de l'avance (liens de utils/tenantLinks). Suivis aussi quand on est déjà sur la page.
 */
async function applyQuery() {
  await ensureLoaded()
  const id = typeof route.query.lease === 'string' ? route.query.lease : null
  if (id && leases.value.some(l => l.id === id)) selectLease(id)
  const invoiceId = typeof route.query.pay === 'string' ? route.query.pay : null
  if (invoiceId && activeLease.value?.invoices?.some(i => i.id === invoiceId)) openPay('loyer', invoiceId)
  const sign = route.query.sign === '1'
  const payEntry = route.hash === `#${LEASE_ENTRY_ANCHOR}`
  if (sign && activeLease.value && canTenantSign(activeLease.value)) leaseModal.value = 'signer-bail'
  if (payEntry && phase.value === 'awaiting_entry') leaseModal.value = 'payer-entree'
  // Retirés de l'adresse : fermer la fenêtre puis revenir ou recharger ne la rouvre pas.
  if (sign || payEntry) router.replace({ query: { ...route.query, sign: undefined }, hash: '' })
}
onMounted(applyQuery)
watch(() => [route.query.lease, route.query.pay, route.query.sign, route.hash], applyQuery)
onMounted(() => useLandlordBauxBadge().markAllSeen())

const phase = computed(() => (activeLease.value ? leasePhase(activeLease.value) : null))
const paidIn = computed(() => phase.value === 'active' || phase.value === 'notice' || phase.value === 'terminated')

function formatDate(iso: string | null | undefined) {
  if (!iso) return ''
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long', year: 'numeric' })
}
/** `unit`/`property` sont réellement `null` sur au moins un bail réel (Lot 37) — jamais supposés présents. */
function leaseLabel(l: { unit: { name: string } | null; property: { name: string } | null }) {
  return [l.unit?.name, l.property?.name].filter(Boolean).join(' — ') || 'Logement'
}
function landlordName() {
  const p = activeLease.value?.landlord
  return `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'votre propriétaire'
}

/* ---- Compte rendu de la dernière action (signature, paiement d'entrée, préavis) ---- */
const flash = computed(() => (leaseFlash.value && leaseFlash.value.leaseId === activeLease.value?.id ? leaseFlash.value : null))
onBeforeUnmount(() => {
  leaseFlash.value = null
  leaseModal.value = ''
})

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
/** Retour de la modale « Alimenter » (montée dans la mise en page) : tampons relus. */
watch(leaseModal, (v, old) => {
  if (!v && old?.startsWith('alimenter')) loadBuffers()
})
const buffers = computed(() => {
  const out: { key: string; label: string; balance: number; target: number; hint: string; modal: 'alimenter-avance' | 'alimenter-prepaye' }[] = []
  if (advanceBuffer.value) out.push({ key: 'avance', label: 'Avance sur loyer', balance: Number(advanceBuffer.value.advance_balance), target: Number(advanceBuffer.value.advance_target), hint: 'Couvre automatiquement une échéance manquée.', modal: 'alimenter-avance' })
  if (prepaidBuffer.value) out.push({ key: 'prepaye', label: 'Loyers payés d\'avance', balance: Number(prepaidBuffer.value.prepaid_balance), target: Number(prepaidBuffer.value.prepaid_target), hint: 'Consommés en priorité sur vos prochaines échéances.', modal: 'alimenter-prepaye' })
  return out
})

/* ---- Paiement automatique ---- */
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

/* ---- Échéances ---- */
const entry = computed(() => (activeLease.value ? entryBreakdown(activeLease.value) : null))
const invoices = computed(() => tenantInvoices(activeLease.value?.invoices))
const INVOICES_SHOWN = 5
const allInvoices = ref(false)
const shownInvoices = computed(() => (allInvoices.value ? invoices.value : invoices.value.slice(0, INVOICES_SHOWN)))
const nextDue = computed(() => nextPayableInvoice(activeLease.value?.invoices))
const late = computed(() => paidIn.value && phase.value !== 'terminated' && lateInvoices(activeLease.value?.invoices).length > 0)

/* ---- Documents ---- */
const docError = ref('')
/** L'erreur s'affiche sous le bouton appuyé : le contrat et les quittances ne sont pas au même endroit. */
const docErrorAt = ref<'contract' | 'invoices'>('contract')
async function previewContract() {
  if (!activeLease.value) return
  const url = `/leases/${activeLease.value.id}/pdf`
  docErrorAt.value = 'contract'
  docError.value = (await doc.open('contract', url, url)) ?? ''
}
async function downloadQuittance(invoiceId: string) {
  docErrorAt.value = 'invoices'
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

/* ---- Caution, une fois le bail terminé ---- */
const { deposit, state: depositState, load: loadDeposit } = useLeaseDeposit(() => activeLease.value?.id, () => phase.value === 'terminated')
const wallet = useTenantWallet()
const answering = ref(false)
function onAnswered(d: Deposit) {
  deposit.value = d
  answering.value = false
  if (!activeLease.value) return
  const accepted = d.outcome === 'accepted'
  leaseFlash.value = { leaseId: activeLease.value.id, text: accepted ? 'Retenue acceptée.' : "Refus envoyé : l'équipe Ekaaro étudie la demande." }
  // Le reste de la caution vient d'arriver sur le solde.
  if (accepted) void wallet.reload()
}
/** Rien à détailler tant qu'il n'y a que la caution : la phrase du haut donne déjà son montant. */
const showDeposit = computed(() => !!deposit.value && (!!deposit.value.claim || deposit.value.status === 'settled' || deposit.value.unused_rent_amount > 0))

/* Blocs secondaires du bail : un seul bandeau d'erreur pour eux (audit D7), un seul « Réessayer ». */
const secondaryFailed = computed(() => buffersState.value === 'error' || inventoriesState.value === 'error' || depositState.value === 'error')
function retrySecondary() {
  if (buffersState.value === 'error') loadBuffers()
  if (inventoriesState.value === 'error') loadInventories()
  if (depositState.value === 'error') loadDeposit()
}
const entryInventory = computed(() => pickInventory(inventories.value, 'entry'))
const exitInventory = computed(() => pickInventory(inventories.value, 'exit'))

const showExit = computed(() => phase.value === 'notice' || phase.value === 'terminated' || !!exitInventory.value)
const departure = computed(() => (activeLease.value ? noticeDepartureDate(activeLease.value) : null))
function edlLabel(inv: InventoryDetail | null) {
  if (!inv) return phase.value === 'terminated' ? 'Non fait' : 'Pas encore prêt'
  if (inv.status === 'pending_signature' && !awaitingMySignature(inv, true)) return 'Chez le propriétaire'
  return INVENTORY_STATUS_LABEL[inv.status] ?? 'Statut inconnu'
}

const NuxtLink = resolveComponent('NuxtLink')
/** Pas encore préparé : une ligne sans lien, il n'y a rien à ouvrir. */
const edlRows = computed(() => {
  const updated = (inv: InventoryDetail) => `Mis à jour le ${formatDate(inv.updated_at)}`
  const rows = [{ label: 'Entrée', icon: ClipboardCheck, inv: entryInventory.value, detail: entryInventory.value ? updated(entryInventory.value) : 'À la remise des clés' }]
  if (showExit.value) rows.push({ label: 'Sortie', icon: DoorOpen, inv: exitInventory.value, detail: exitInventory.value ? updated(exitInventory.value) : departure.value ? `Avant le ${formatDate(departure.value)}` : 'À votre départ' })
  return rows
})

/* ---- Où en est le bail, et la suite ---- */
const inventoryToSign = computed(() => (awaitingMySignature(exitInventory.value, true) ? 'exit' as const : awaitingMySignature(entryInventory.value, true) ? 'entry' as const : null))
const view = computed(() => (activeLease.value ? tenantLeaseView(activeLease.value, { landlord: landlordName(), inventoryToSign: inventoryToSign.value, deposit: depositState.value === 'ready' ? deposit.value : undefined }) : null))
const edlLink = computed(() => `/locataire/edl?lease=${activeLease.value?.id}`)
const inventoryLink = computed(() => {
  const inv = inventoryToSign.value === 'exit' ? exitInventory.value : entryInventory.value
  return inv ? `${edlLink.value}&inventory=${inv.id}` : edlLink.value
})
/** « Fin de bail » n'aide pas à préparer un bail : l'avancement s'arrête à « Bail actif ». */
const PREPARATION_STEPS = LEASE_STEPS.slice(0, 4)
const preparing = computed(() => ['draft', 'awaiting_tenant', 'awaiting_entry'].includes(phase.value ?? ''))
const canWrite = computed(() => !!activeLease.value?.unit?.id && !!(activeLease.value.landlord_id ?? activeLease.value.landlord?.id) && !['cancelled_unpaid', 'withdrawn', 'draft'].includes(phase.value ?? ''))
const SUPPORT_LINK = { path: '/contact', query: { sujet: 'Caution ou état des lieux' } }

const menu = computed<ActionMenuItem[]>(() => {
  switch (phase.value) {
    case 'awaiting_tenant': return activeLease.value && canTenantSign(activeLease.value) ? [{ key: 'decline', label: 'Refuser le bail', icon: X, danger: true }] : []
    case 'active': return [{ key: 'notice', label: 'Donner mon préavis', icon: LogOut }]
    case 'notice': return [{ key: 'keep', label: 'Annuler mon préavis', icon: Undo2 }]
    default: return []
  }
})
const asking = ref<'' | 'decline' | 'keep'>('')
function onMenu(key: string) {
  if (key === 'notice') { leaseModal.value = 'preavis'; return }
  declineError.value = ''
  cancelNoticeError.value = ''
  asking.value = key as 'decline' | 'keep'
}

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
    asking.value = ''
    leaseFlash.value = { leaseId: lease.id, text: 'Préavis annulé : votre bail se poursuit. Votre propriétaire en a reçu la notification.' }
  } catch (e) {
    cancelNoticeError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le préavis n'a pas pu être annulé.") : "Le préavis n'a pas pu être annulé."
  } finally {
    cancelNoticeLoading.value = false
  }
}

/* ---- Refuser un bail reçu, avant de le signer ---- */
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
    asking.value = ''
    leaseFlash.value = { leaseId: lease.id, text: 'Bail refusé : le propriétaire est prévenu. Vous n\'avez rien à payer.' }
  } catch (e) {
    declineError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le bail n'a pas pu être refusé.") : "Le bail n'a pas pu être refusé."
  } finally {
    declineLoading.value = false
  }
}
watch(() => activeLease.value?.id, () => { asking.value = ''; answering.value = false; allInvoices.value = false; docError.value = ''; writeError.value = ''; autoDebitError.value = '' })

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
    <div v-if="(leaseState === 'loading' || leaseState === 'idle') && !activeLease" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="200" :lines="1" />
      <DataSkeletonCard :height="200" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="leaseState === 'error'" tone="danger">
      Impossible de charger votre bail pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="reloadLeases">Réessayer</button>
    </FeedbackAlertBanner>

    <!-- Un seul bouton (audit Airbnb, D6) : les candidatures en cours restent dans « Mes démarches ». -->
    <FeedbackEmptyState
      v-else-if="leaseState === 'empty' || !activeLease || !phase || !view"
      :icon="KeyRound"
      title="Aucun bail pour l'instant"
      description="Quand un propriétaire retiendra votre candidature et vous enverra un bail, vous le lirez et le signerez ici."
      action-label="Trouver un logement"
      to="/recherche"
      suggest
    />

    <div v-else class="flex flex-col gap-4.5">
      <!-- Un seul bandeau pour les blocs secondaires en échec (avance, états des lieux) ; « Réessayer » les relance tous. -->
      <FeedbackPartialError v-if="secondaryFailed" @retry="retrySecondary" />
      <div v-if="flash" class="flex items-start gap-3 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">
        <p class="m-0 flex-1">
          {{ flash.text }}
          <NuxtLink v-if="flash.next" :to="flash.next.to" class="ml-1 font-bold underline">{{ flash.next.label }}</NuxtLink>
        </p>
        <button type="button" aria-label="Masquer" class="flex-none text-green-900/70 hover:text-green-900" @click="leaseFlash = null"><X class="h-4 w-4" :stroke-width="1.9" /></button>
      </div>

      <DataColumns>
        <!-- 1. Quel logement, où en est le bail, et la seule chose à faire maintenant. -->
        <DataItemHead :title="leaseLabel(activeLease)" :subtitle="`Propriétaire : ${activeLease.landlord ? landlordName() : 'non précisé'}`" :text="view.text" :hint="view.hint" :error="writeError">
          <template #lead><DataIconTile :icon="KeyRound" :muted="['terminated', 'cancelled_unpaid', 'withdrawn'].includes(phase)" /></template>
          <template #badges>
            <CoreBadge v-if="late" tone="danger">Loyer en retard</CoreBadge>
            <CoreBadge :tone="LEASE_PHASE_TONE[phase]">{{ TENANT_LEASE_PHASE_LABEL[phase] }}</CoreBadge>
          </template>
          <DataSteps v-if="preparing" class="mt-5" :steps="PREPARATION_STEPS" :current="leaseStepIndex(phase)" />
          <template v-if="view.action || canWrite || menu.length" #actions>
            <CoreButton v-if="view.action === 'sign'" class="max-sm:flex-1" @click="leaseModal = 'signer-bail'">Lire et signer</CoreButton>
            <CoreButton v-else-if="view.action === 'pay-entry'" class="max-sm:flex-1" @click="leaseModal = 'payer-entree'">Payer {{ formatFcfaShort(entry?.total ?? 0) }}</CoreButton>
            <CoreButton v-else-if="view.action === 'pay-rent' && nextDue" class="max-sm:flex-1" @click="openPay('loyer', nextDue.id)">Payer {{ formatFcfaShort(Number(nextDue.amount)) }}</CoreButton>
            <CoreButton v-else-if="view.action === 'sign-inventory'" class="max-sm:flex-1" @click="navigateTo(inventoryLink)">Lire et signer</CoreButton>
            <CoreButton v-else-if="view.action === 'answer-deposit'" class="max-sm:flex-1" @click="answering = true">Répondre</CoreButton>
            <CoreButton v-else-if="view.action === 'support'" class="max-sm:flex-1" @click="navigateTo(SUPPORT_LINK)">Contacter le support</CoreButton>
            <CoreButton v-else-if="view.action === 'search'" class="max-sm:flex-1" @click="navigateTo('/recherche')">Chercher un logement</CoreButton>
            <CoreButton v-if="canWrite" tone="secondary" class="inline-flex items-center gap-1.5" :disabled="writing" aria-label="Écrire au propriétaire" @click="writeLandlord"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /><span :class="view.action ? 'max-sm:hidden' : ''">Écrire</span></CoreButton>
            <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="onMenu" />
          </template>
        </DataItemHead>

        <DepositDetails v-if="deposit && showDeposit" :deposit="deposit" side="tenant" />

        <!-- 2. Les échéances : ce qui reste à payer en tête, les quittances ensuite. -->
        <section v-if="invoices.length" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <h2 class="m-0 text-[18px] font-bold">Échéances</h2>
          <ul class="m-0 mt-1.5 list-none p-0">
            <li v-for="inv in shownInvoices" :key="inv.id" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0 last:pb-0">
              <div class="min-w-0 flex-1">
                <p class="m-0 text-[15px] font-bold">{{ formatDate(inv.due_date) }}</p>
                <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ formatFcfa(Number(inv.amount)) }}</p>
              </div>
              <button v-if="invoiceView(inv).payable" type="button" class="min-h-11 px-2 text-[14px] font-bold text-green-700" :aria-label="`Payer l'échéance du ${formatDate(inv.due_date)}`" @click="openPay('loyer', inv.id)">Payer</button>
              <button v-else-if="inv.status === 'paid'" type="button" class="min-h-11 whitespace-nowrap px-2 text-[14px] font-bold text-green-700 disabled:opacity-60" :disabled="doc.loadingKey.value === inv.id" @click="downloadQuittance(inv.id)">{{ doc.loadingKey.value === inv.id ? 'Ouverture…' : 'Quittance' }}</button>
              <CoreBadge :tone="invoiceView(inv).tone">{{ invoiceView(inv).label }}</CoreBadge>
            </li>
          </ul>
          <button v-if="invoices.length > INVOICES_SHOWN" type="button" class="mt-2 min-h-11 text-[14px] font-bold text-green-700" @click="allInvoices = !allInvoices">{{ allInvoices ? 'Voir moins' : `Voir les ${invoices.length} échéances` }}</button>
          <p v-if="docError && docErrorAt === 'invoices'" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">{{ docError }}</p>
        </section>

        <!-- 3. Comment le loyer se paie : automatiquement ou non, et ce qui est mis de côté. -->
        <section v-if="phase === 'active' || phase === 'notice'" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <h2 class="m-0 mb-3.5 text-[18px] font-bold">Paiement du loyer</h2>
          <FormsToggle
            :class="autoDebitLoading ? 'pointer-events-none opacity-60' : ''"
            :model-value="activeLease.auto_debit_enabled"
            label="Paiement automatique"
            hint="Le loyer est pris sur votre solde à chaque échéance"
            @update:model-value="toggleAutoDebit"
          />
          <p v-if="autoDebitError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">{{ autoDebitError }}</p>
          <DataSkeletonCard v-if="buffersState === 'loading'" class="mt-3.5" :height="56" :lines="0" />
          <div v-for="b in buffers" :key="b.key" class="mt-3.5 flex items-center gap-3 border-t border-sand-200 pt-3.5">
            <div class="min-w-0 flex-1">
              <p class="m-0 text-[15px] font-bold">{{ b.label }}<span class="font-normal text-[var(--text-muted)]"> · {{ b.balance >= b.target ? formatFcfaShort(b.balance) : `${formatFcfaShort(b.balance)} sur ${formatFcfaShort(b.target)}` }}</span></p>
              <p class="mb-0 mt-[3px] text-[14px] text-[var(--text-muted)]">{{ b.hint }}</p>
            </div>
            <button v-if="b.target > b.balance" type="button" class="min-h-11 flex-none px-2 text-[14px] font-bold text-green-700" @click="leaseModal = b.modal">Alimenter</button>
          </div>
        </section>

        <template #side>
          <!-- 4. Les conditions et le contrat. -->
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 mb-2.5 text-[18px] font-bold">Conditions</h2>
            <DataMoneyLine :label="RENT_LABEL[activeLease.billing_frequency ?? 'monthly']" :value="formatFcfa(Number(activeLease.signed_rent))" />
            <DataMoneyLine :label="phase === 'terminated' ? 'Caution' : 'Caution, gardée par Ekaaro'" :value="formatFcfa(entry?.deposit ?? 0)" />
            <DataMoneyLine v-if="entry?.advance" label="Avance sur loyer" :value="formatFcfa(entry.advance)" />
            <DataMoneyLine v-if="entry?.prepaid" label="Loyers payés d'avance" :value="formatFcfa(entry.prepaid)" />
            <DataMoneyLine v-if="activeLease.entry_paid_at || preparing" :label="activeLease.entry_paid_at ? `Payé à l'entrée, le ${formatDate(activeLease.entry_paid_at)}` : 'À payer à l\'entrée'" :value="formatFcfa(entry?.total ?? 0)" total />
            <p class="mb-0 mt-3.5 text-[15px] text-[var(--text-secondary)]">
              <template v-if="activeLease.end_date">Du {{ formatDate(activeLease.start_date) }} au {{ formatDate(activeLease.end_date) }}</template><template v-else>À partir du {{ formatDate(activeLease.start_date) }}, sans date de fin</template> · préavis : {{ activeLease.notice_period ?? 3 }} mois
            </p>
            <button v-if="phase !== 'draft'" type="button" class="mt-3.5 flex min-h-14 w-full items-center gap-3 border-t border-sand-200 pt-3.5 text-left disabled:opacity-60" :disabled="doc.loadingKey.value === 'contract'" @click="previewContract">
              <FileText class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
              <span class="min-w-0 flex-1 text-[15px] font-bold">Contrat de bail</span>
              <span class="text-[14px] font-bold text-green-700">{{ doc.loadingKey.value === 'contract' ? 'Ouverture…' : 'Ouvrir' }}</span>
            </button>
            <p v-if="docError && docErrorAt === 'contract'" class="mb-0 mt-1 text-[14px] font-semibold text-danger-fg" role="alert">{{ docError }}</p>
          </section>

          <!-- 5. Les états des lieux, une fois le bail signé des deux côtés. -->
          <section v-if="!['draft', 'awaiting_tenant', 'cancelled_unpaid', 'withdrawn'].includes(phase) && inventoriesState === 'ready'" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 text-[18px] font-bold">États des lieux</h2>
            <component
              :is="row.inv ? NuxtLink : 'div'"
              v-for="(row, i) in edlRows"
              :key="row.label"
              v-bind="row.inv ? { to: `${edlLink}&inventory=${row.inv.id}` } : {}"
              class="flex min-h-14 items-center gap-3 py-2.5 text-inherit no-underline"
              :class="i ? 'border-t border-sand-200' : 'mt-1.5'"
            >
              <component :is="row.icon" class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block text-[15px] font-bold">{{ row.label }}</span>
                <span class="block text-[14px] text-[var(--text-muted)]">{{ row.detail }}</span>
              </span>
              <CoreBadge :tone="row.inv?.status === 'signed' ? 'ok' : row.inv ? 'warn' : 'neutral'">{{ edlLabel(row.inv) }}</CoreBadge>
            </component>
          </section>
        </template>
      </DataColumns>
    </div>

    <TenantDepositAnswerModal v-if="answering && deposit" :deposit="deposit" @close="answering = false" @sent="onAnswered" />
    <TenantEntryPayModal v-if="leaseModal === 'payer-entree' && activeLease" :lease="activeLease" @close="leaseModal = ''" />
    <CoreConfirmModal
      v-if="asking === 'decline'"
      title="Refuser ce bail ?"
      :text="`Vous ne pourrez plus le signer et ${landlordName()} en sera prévenu. Vous n'avez rien à payer.`"
      confirm="Refuser le bail"
      :busy="declineLoading"
      :error="declineError"
      @close="asking = ''"
      @confirm="declineLease"
    />
    <CoreConfirmModal
      v-if="asking === 'keep'"
      title="Annuler votre préavis ?"
      :text="`Le bail se poursuit sans date de départ et ${landlordName()} en reçoit la notification.`"
      confirm="Annuler le préavis"
      :busy="cancelNoticeLoading"
      :error="cancelNoticeError"
      @close="asking = ''"
      @confirm="cancelNotice"
    />
  </div>
</template>
