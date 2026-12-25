<script setup lang="ts">
import { ArrowLeft, ClipboardCheck, DoorOpen, ExternalLink, FileText, HandCoins, LifeBuoy, MessageCircle, Pencil, Scale, Send, Trash, Undo2, X } from '@lucide/vue'
import type { InventoryDetail, InventoryType, LeaseSummary, UpdateLeaseDraftPayload } from '~/types/tenant'
import type { Deposit } from '~/types/deposit'
import type { RecoveryDossier, RecoveryRequest } from '~/types/recovery'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { LeaseActionKind } from '~/components/pro/LeaseActionModal.vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import {
  cancelUnpaidState, entryBreakdown, invoiceView, leasePhase, leaseStepIndex, LEASE_PHASE_LABEL,
  LEASE_PHASE_TONE, LEASE_STEPS, noticeDepartureDate, RENT_LABEL, sortInvoices
} from '~/utils/leases'
import { overdueSummary } from '~/utils/leaseOverdue'
import { contractTypeLabel } from '~/utils/leaseDraft'
import { awaitingMySignature, exitDegradations, INVENTORY_STATUS_LABEL, pickInventory } from '~/utils/inventories'
import { canRelease, depositPersonName, ownerDepositSituation } from '~/utils/deposit'
import { canRequestDossier } from '~/utils/recovery'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

const route = useRoute()
const leaseId = computed(() => String(route.params.id))
const leasesApi = useLeasesApi()
const inventoriesApi = useInventoriesApi()
const messagingApi = useMessagingApi()
const doc = useOpenDocument()

/** Anciens baux dont Ekaaro n'a pas encaissé la caution, ou bail incohérent : le support s'en charge. */
const SUPPORT_LINK = { path: '/contact', query: { sujet: 'Caution ou état des lieux' } }

/** Pas de `GET /leases/:id` côté API : la fiche relit `GET /leases/my`. */
const lease = ref<LeaseSummary | null>(null)
const state = ref<'loading' | 'error' | 'missing' | 'ready'>('loading')
async function load() {
  if (!lease.value) state.value = 'loading'
  try {
    const all = await leasesApi.fetchMine()
    lease.value = all.find(l => l.id === leaseId.value) ?? null
    state.value = lease.value ? 'ready' : 'missing'
    if (lease.value) loadInventories()
  } catch {
    if (!lease.value) state.value = 'error'
  }
}
onMounted(load)
watch(leaseId, () => { lease.value = null; flash.value = ''; load() })

const phase = computed(() => (lease.value ? leasePhase(lease.value) : null))
/* Brouillon dont la date de début est passée (candidat retenu avec une date dépassée) : la fenêtre « Retenir »
 * demande de la corriger dans le brouillon, la page le rappelle tant que ce n'est pas fait. */
const todayIso = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const startPassed = computed(() => phase.value === 'draft' && !!lease.value?.start_date && lease.value.start_date.slice(0, 10) < todayIso)
const entry = computed(() => (lease.value ? entryBreakdown(lease.value) : null))
const tenantName = computed(() => `${lease.value?.tenant.first_name ?? ''} ${lease.value?.tenant.last_name ?? ''}`.trim() || 'le locataire')
const departure = computed(() => (lease.value ? noticeDepartureDate(lease.value) : null))
const unpaid = computed(() => (lease.value ? cancelUnpaidState(lease.value) : null))
const late = computed(() => (phase.value === 'active' || phase.value === 'notice' ? overdueSummary(lease.value?.invoices) : { count: 0, total: 0 }))
/** Ce qui reste dû d'abord (le plus ancien en tête), puis l'historique du plus récent au plus ancien. */
const invoices = computed(() => {
  const all = sortInvoices(lease.value?.invoices)
  const due = all.filter(i => invoiceView(i).label === 'En retard')
  return [...due, ...all.filter(i => !due.includes(i)).reverse()]
})
const INVOICES_SHOWN = 5
const allInvoices = ref(false)
const shownInvoices = computed(() => (allInvoices.value ? invoices.value : invoices.value.slice(0, INVOICES_SHOWN)))
const paidTotal = computed(() => (lease.value?.invoices ?? []).filter(i => i.status === 'paid').reduce((s, i) => s + Number(i.amount), 0))

function formatDate(iso: string | null | undefined, withTime = false) {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  const day = frDate(d, { day: 'numeric', month: 'long', year: 'numeric' })
  return withTime ? `${day} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : day
}

const actionError = ref('')
const flash = ref('')
const busy = ref(false)
async function run(action: () => Promise<unknown>, fallback: string, success: string) {
  busy.value = true
  actionError.value = ''
  flash.value = ''
  try {
    await action()
    await load()
    flash.value = success
    return true
  } catch (e) {
    actionError.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
    return false
  } finally {
    busy.value = false
  }
}

/* ---- Modifications et décisions, chacune dans sa fenêtre ---- */
/** Modifier un brouillon et l'envoyer exigent une identité validée (403 `error.KYC_REQUIRED`). */
const { requireVerified } = useVerification()
const editing = ref(false)
function startEdit() {
  if (!requireVerified('modifier ce bail')) return
  actionError.value = ''
  editing.value = true
}
async function saveEdit(payload: UpdateLeaseDraftPayload) {
  if (await run(() => leasesApi.updateDraft(leaseId.value, payload), "Le bail n'a pas pu être modifié.", 'Brouillon mis à jour. Relisez le contrat, puis envoyez-le.')) editing.value = false
}

const asking = ref<LeaseActionKind | ''>('')
function ask(kind: LeaseActionKind) {
  if (kind === 'send' && !requireVerified('envoyer ce bail')) return
  actionError.value = ''
  asking.value = kind
}
async function decide(reason: string) {
  const id = leaseId.value
  const who = tenantName.value
  let ok = false
  switch (asking.value) {
    case 'send': ok = await run(() => leasesApi.send(id), "Le bail n'a pas pu être envoyé.", `Bail signé et envoyé : ${who} peut maintenant le signer à son tour.`); break
    case 'withdraw': ok = await run(() => leasesApi.withdraw(id), "Le bail n'a pas pu être retiré.", `Bail retiré : le logement redevient disponible et ${who} est prévenu.`); break
    case 'cancel': ok = await run(() => leasesApi.cancelUnpaid(id), "Le bail n'a pas pu être annulé.", 'Bail annulé : le logement redevient disponible à cette période.'); break
    case 'terminate': ok = await run(() => leasesApi.terminate(id, reason), "Le bail n'a pas pu être résilié.", `Bail résilié : le logement redevient disponible et le motif a été transmis à ${who}.`); break
    case 'delete': await deleteDraft(); return
  }
  if (ok) asking.value = ''
}

/** Supprime un brouillon jamais envoyé et libère le blocage de calendrier (#58) — retour à la liste, le bail n'existe plus. */
async function deleteDraft() {
  busy.value = true
  actionError.value = ''
  try {
    await leasesApi.remove(leaseId.value)
    await navigateTo('/pro/baux')
  } catch (e) {
    actionError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le brouillon n'a pas pu être supprimé.") : "Le brouillon n'a pas pu être supprimé."
  } finally {
    busy.value = false
  }
}

/* ---- États des lieux ---- */
const inventories = ref<InventoryDetail[]>([])
/** Tant que la liste n'est pas lue, ouvrir l'éditeur créerait un doublon côté API (#58). */
const inventoriesLoaded = ref(false)
async function loadInventories() {
  try {
    inventories.value = await inventoriesApi.fetchByLease(leaseId.value)
  } catch {
    inventories.value = []
  } finally {
    inventoriesLoaded.value = true
  }
}
const entryInv = computed(() => pickInventory(inventories.value, 'entry'))
const exitInv = computed(() => pickInventory(inventories.value, 'exit'))
const showExit = computed(() => phase.value === 'notice' || phase.value === 'terminated' || !!exitInv.value)
const edlOpen = ref<InventoryType | null>(null)
function edlLabel(inv: InventoryDetail | null) {
  if (!inv) return 'À faire'
  if (awaitingMySignature(inv, false)) return 'À signer'
  if (inv.status === 'pending_signature') return 'Chez le locataire'
  return INVENTORY_STATUS_LABEL[inv.status] ?? 'Statut inconnu'
}

/* ---- Caution, une fois le bail terminé ---- */
const depositsApi = useDepositsApi()
const { deposit, state: depositState, load: loadDeposit } = useLeaseDeposit(() => lease.value?.id, () => phase.value === 'terminated')
const depositTenant = computed(() => depositPersonName(lease.value?.tenant, 'votre locataire'))
const depositView = computed(() => {
  if (!deposit.value) return null
  const v = ownerDepositSituation(deposit.value, depositTenant.value)
  const waiting = deposit.value.status === 'awaiting_inventory' && exitInv.value?.status === 'pending_signature' && !awaitingMySignature(exitInv.value, false)
  return waiting ? { ...v, text: `L'état des lieux de sortie attend la signature de ${depositTenant.value}.` } : v
})
/** Rien à détailler tant qu'il n'y a que la caution : la phrase du haut donne déjà son montant. */
const showDeposit = computed(() => !!deposit.value && (!!deposit.value.claim || deposit.value.status === 'settled' || deposit.value.unused_rent_amount > 0))
const degradations = computed(() => (exitInv.value && entryInv.value ? exitDegradations(exitInv.value.rooms, entryInv.value.rooms) : []))
const depositModal = ref<'claim' | 'release' | ''>('')
function onClaimed(d: Deposit) {
  deposit.value = d
  depositModal.value = ''
  flash.value = `Demande envoyée : ${depositTenant.value} a 7 jours pour répondre.`
}
async function releaseDeposit() {
  const id = deposit.value?.id
  if (!id) return
  if (await run(async () => { deposit.value = await depositsApi.release(id) }, "La caution n'a pas pu être rendue.", `Caution rendue : ${depositTenant.value} reçoit une notification.`)) depositModal.value = ''
}
/** L'état des lieux de sortie signé fait partir le délai de retenue. */
function onInventorySaved() {
  loadInventories()
  loadDeposit()
}

/* ---- Dossier de recouvrement : loyers impayés, pendant le bail ou après ---- */
const me = useAuthUser()
const overdueInvoices = computed(() => sortInvoices(lease.value?.invoices).filter(i => i.status === 'overdue'))
/** Réservé au propriétaire du bail : l'API le refuse à l'agent d'un mandat. */
const recoverable = computed(() => ['active', 'notice', 'terminated'].includes(phase.value ?? '') && (lease.value?.landlord_id ?? lease.value?.landlord?.id) === me.value?.id)
const { list: recovery, failed: recoveryFailed, load: loadRecovery } = useLeaseRecovery(() => lease.value?.id, () => recoverable.value)
const canAskRecovery = computed(() => !!recovery.value && canRequestDossier(recovery.value.dossiers, lease.value?.invoices))
const recoveryModal = ref<'ask' | 'recharge' | ''>('')
const missingForRecovery = ref(0)
function onRecoveryRecharge(missing: number) {
  missingForRecovery.value = missing
  recoveryModal.value = 'recharge'
}
function onRecoveryRequested(res: RecoveryRequest) {
  recoveryModal.value = ''
  flash.value = res.charged || res.dossier.status === 'pending'
    ? 'Dossier demandé : il est prêt en une ou deux minutes. Vous recevrez une notification.'
    : 'Ce dossier est déjà payé : rien n\'a été débité.'
  loadRecovery()
}
const recoveryError = ref('')
async function openRecovery(d: RecoveryDossier) {
  if (d.download_url) recoveryError.value = (await doc.openReady(d.id, d.download_url)) ?? ''
}

/* ---- Contact et documents ---- */
const contacting = ref(false)
async function contactTenant() {
  const l = lease.value
  if (!l?.unit) return
  contacting.value = true
  actionError.value = ''
  try {
    const conv = await messagingApi.openConversation(l.unit.id, l.tenant.id)
    await navigateTo(`/pro/messages?conversation=${conv.id}`)
  } catch (e) {
    actionError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Impossible d'ouvrir la conversation.") : "Impossible d'ouvrir la conversation."
  } finally {
    contacting.value = false
  }
}
const docError = ref('')
async function openContract() {
  const url = `/leases/${leaseId.value}/pdf`
  docError.value = (await doc.open('contract', url, url)) ?? ''
}
async function openQuittance(id: string) {
  docError.value = (await doc.open(id, `/leases/invoice/${id}/pdf`)) ?? ''
}

/** Où en est le bail : une phrase, et ce qui va se passer ensuite. */
const situation = computed<{ text: string; hint: string }>(() => {
  const l = lease.value
  if (!l) return { text: '', hint: '' }
  const who = tenantName.value
  switch (phase.value) {
    case 'draft': return { text: `Pas encore envoyé à ${who}.`, hint: 'Relisez les conditions et le contrat, puis envoyez-le. Le logement reste bloqué dans votre calendrier tant que le brouillon existe.' }
    case 'awaiting_tenant': return { text: `Vous avez signé le ${formatDate(l.signed_at_landlord)}. À ${who} de signer.`, hint: 'Une notification lui a été envoyée.' }
    case 'awaiting_entry': return {
      text: `En attente de la caution et de l'avance : ${formatFcfa(entry.value?.total ?? 0)}.`,
      hint: unpaid.value?.allowed ? 'Toujours impayées après 72 h : vous pouvez annuler le bail.' : `Le bail devient actif dès que ${who} paie.${unpaid.value ? ` Sans paiement, vous pourrez l'annuler dans ${unpaid.value.hoursLeft} h.` : ''}`
    }
    case 'active': case 'notice': {
      if (late.value.count) return { text: `${late.value.count > 1 ? `${late.value.count} échéances en retard` : 'Une échéance en retard'} : ${formatFcfa(late.value.total)} à recevoir.`, hint: phase.value === 'notice' ? `Départ prévu le ${formatDate(departure.value)}. Les loyers restent dus jusque-là.` : `Écrivez à ${who} pour convenir du paiement.` }
      if (phase.value === 'notice') return { text: `Départ prévu le ${formatDate(departure.value)}.`, hint: 'Faites l\'état des lieux de sortie avant cette date. Le bail se clôt ensuite de lui-même.' }
      return {
        text: l.next_billing_date ? `Prochaine échéance le ${formatDate(l.next_billing_date)}.` : 'Bail en cours.',
        hint: l.auto_debit_enabled ? 'Le loyer est payé automatiquement à chaque échéance.' : 'Le paiement automatique n\'est pas activé.'
      }
    }
    case 'terminated': {
      if (depositView.value) return depositView.value
      const text = l.end_date ? `Terminé le ${formatDate(l.end_date)}.` : 'Terminé.'
      return { text, hint: depositState.value === 'ready' ? `Pour la caution (${formatFcfa(Number(l.deposit_amount))}), écrivez au support : il la règle avec vous et ${who}.` : '' }
    }
    case 'cancelled_unpaid': return { text: 'La caution et l\'avance n\'ont pas été payées dans les 72 heures suivant la signature.', hint: '' }
    case 'withdrawn': return { text: 'Annulé avant la signature du locataire.', hint: 'Rien n\'a été payé. Pour louer ce logement, préparez un nouveau bail.' }
    default: return { text: 'La caution et l\'avance sont payées, mais le bail n\'est plus actif.', hint: 'Aucune action n\'est possible depuis l\'application : contactez le support.' }
  }
})
const preparing = computed(() => ['draft', 'awaiting_tenant', 'awaiting_entry'].includes(phase.value ?? ''))
/** « Fin de bail » n'aide pas à préparer un bail : l'avancement s'arrête à « Bail actif ». */
const PREPARATION_STEPS = LEASE_STEPS.slice(0, 4)
const needsExitInventory = computed(() => (phase.value === 'notice' || deposit.value?.status === 'awaiting_inventory') && inventoriesLoaded.value && exitInv.value?.status !== 'signed')
const needsSupport = computed(() => phase.value === 'inconsistent' || (phase.value === 'terminated' && depositState.value === 'ready' && !deposit.value))
const canAskClaim = computed(() => depositView.value?.action === 'claim')

const menu = computed<ActionMenuItem[]>(() => {
  const recover: ActionMenuItem[] = canAskRecovery.value ? [{ key: 'recovery', label: 'Dossier de recouvrement', icon: Scale }] : []
  switch (phase.value) {
    case 'draft': return [
      { key: 'contract', label: 'Relire le contrat', icon: FileText },
      { key: 'write', label: 'Écrire au locataire', icon: MessageCircle },
      { key: 'delete', label: 'Supprimer le brouillon', icon: Trash, danger: true }
    ]
    case 'awaiting_tenant': return [{ key: 'withdraw', label: 'Retirer le bail', icon: Undo2, danger: true }]
    case 'awaiting_entry': return unpaid.value?.allowed ? [{ key: 'cancel', label: 'Annuler le bail', icon: X, danger: true }] : []
    case 'active': case 'notice': return [...recover, { key: 'terminate', label: 'Résilier le bail', icon: X, danger: true }]
    case 'terminated': return [
      ...(deposit.value && canRelease(deposit.value) ? [{ key: 'release', label: 'Rendre toute la caution', icon: HandCoins }] : []),
      ...(canAskClaim.value && lease.value?.unit ? [{ key: 'write', label: 'Écrire au locataire', icon: MessageCircle }] : []),
      ...recover
    ]
    default: return []
  }
})
function onMenu(key: string) {
  if (key === 'contract') openContract()
  else if (key === 'write') contactTenant()
  else if (key === 'recovery') recoveryModal.value = 'ask'
  else if (key === 'release') { actionError.value = ''; depositModal.value = 'release' }
  else ask(key as LeaseActionKind)
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/pro/baux" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Baux
    </NuxtLink>

    <div v-if="state === 'loading'" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="200" :lines="1" />
      <DataSkeletonCard :height="200" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger ce bail pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>
    <ProEmptyPanel v-else-if="state === 'missing' || !lease || !phase" :icon="FileText" title="Bail introuvable" text="Il a peut-être été supprimé (un brouillon jamais envoyé), ou il ne vous concerne pas." />

    <div v-else class="flex flex-col gap-4.5">
      <p v-if="flash" class="m-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

      <DataColumns>
        <!-- 1. Qui, où, où en est le bail, et la suite à donner. -->
        <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="flex items-start gap-3.5">
            <CoreAvatar :name="tenantName" :size="46" class="flex-none" />
            <div class="min-w-0 flex-1">
              <h2 class="m-0 font-display text-[21px] font-bold leading-tight tracking-[-.02em] [overflow-wrap:anywhere] sm:text-[24px]">{{ tenantName }}</h2>
              <p class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">
                <NuxtLink v-if="lease.unit && lease.property" :to="`/pro/biens/fiche?id=${lease.property.id}`" class="text-inherit underline decoration-[var(--border-default)] underline-offset-2 hover:text-green-700">{{ lease.unit.name }} — {{ lease.property.name }}</NuxtLink>
                <template v-else>{{ [lease.unit?.name ?? 'Logement supprimé', lease.property?.name].filter(Boolean).join(' — ') }}</template>
              </p>
              <p class="mb-0 mt-2.5 flex flex-wrap gap-2">
                <CoreBadge v-if="late.count" tone="danger">Loyer en retard</CoreBadge>
                <CoreBadge :tone="LEASE_PHASE_TONE[phase]">{{ LEASE_PHASE_LABEL[phase] }}</CoreBadge>
              </p>
            </div>
          </div>

          <DataSteps v-if="preparing" class="mt-5" :steps="PREPARATION_STEPS" :current="leaseStepIndex(phase)" />

          <p class="mb-0 mt-5 text-[16px] font-bold" :class="late.count ? 'text-danger-fg' : ''">{{ situation.text }}</p>
          <p v-if="situation.hint" class="mb-0 mt-1 text-[15px] leading-[1.55] text-[var(--text-muted)]">{{ situation.hint }}</p>
          <p v-if="startPassed" class="mb-0 mt-3 rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-[14px] font-semibold leading-[1.5] text-warn-fg-deep">La date de début ({{ formatDate(lease.start_date) }}) est déjà passée : changez-la avec «&nbsp;Modifier&nbsp;» avant d'envoyer.</p>

          <div class="mt-4.5 flex items-center gap-2 border-t border-sand-200 pt-4.5">
            <template v-if="phase === 'draft'">
              <CoreButton class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" :disabled="busy" @click="ask('send')"><Send class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />Signer et envoyer</CoreButton>
              <CoreButton tone="secondary" class="inline-flex items-center gap-1.5" :disabled="busy" @click="startEdit"><Pencil class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />Modifier</CoreButton>
            </template>
            <template v-else>
              <CoreButton v-if="needsExitInventory && !late.count" class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" @click="edlOpen = 'exit'"><DoorOpen class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />État des lieux<span class="-ml-0.5 max-sm:hidden">de sortie</span></CoreButton>
              <CoreButton v-else-if="canAskClaim" class="max-sm:flex-1" @click="depositModal = 'claim'">Demander une retenue</CoreButton>
              <CoreButton v-else-if="needsSupport" class="inline-flex items-center justify-center gap-1.5 max-sm:flex-1" @click="navigateTo(SUPPORT_LINK)"><LifeBuoy class="h-4 w-4 max-sm:hidden" :stroke-width="1.9" aria-hidden="true" />Contacter le support</CoreButton>
              <CoreButton v-if="lease.unit && !canAskClaim" :tone="late.count ? 'primary' : 'secondary'" class="inline-flex items-center gap-1.5" :disabled="contacting" aria-label="Écrire au locataire" @click="contactTenant"><MessageCircle class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /><span :class="(needsExitInventory && !late.count) || needsSupport ? 'max-sm:hidden' : ''">Écrire au locataire</span></CoreButton>
            </template>
            <CoreActionMenu v-if="menu.length" class="ml-auto" :items="menu" label="Autres actions" @select="onMenu" />
          </div>
          <p v-if="depositState === 'error'" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">La caution ne peut pas s'afficher pour le moment. <button type="button" class="font-bold underline" @click="loadDeposit">Réessayer</button></p>
          <p v-if="(actionError && !asking && !editing && !depositModal) || docError" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ actionError || docError }}</p>
        </section>

        <DepositDetails v-if="deposit && showDeposit" :deposit="deposit" side="landlord" />

        <!-- 2. Les échéances : ce qui reste dû en tête. -->
        <section v-if="invoices.length" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 class="m-0 text-[18px] font-bold">Échéances</h2>
            <p v-if="paidTotal" class="m-0 text-[14px] text-[var(--text-muted)]">{{ formatFcfa(paidTotal) }} encaissés</p>
          </div>
          <ul class="m-0 mt-1.5 list-none p-0">
            <li v-for="inv in shownInvoices" :key="inv.id" class="flex items-center gap-3 border-b border-sand-200 py-3 last:border-b-0 last:pb-0">
              <div class="min-w-0 flex-1">
                <p class="m-0 text-[15px] font-bold">{{ formatDate(inv.due_date) }}</p>
                <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ formatFcfa(Number(inv.amount)) }}</p>
              </div>
              <button v-if="inv.status === 'paid'" type="button" class="min-h-11 whitespace-nowrap px-2 text-[14px] font-bold text-green-700 disabled:opacity-60" :disabled="doc.loadingKey.value === inv.id" @click="openQuittance(inv.id)">{{ doc.loadingKey.value === inv.id ? 'Ouverture…' : 'Quittance' }}</button>
              <CoreBadge :tone="invoiceView(inv).tone">{{ invoiceView(inv).label }}</CoreBadge>
            </li>
          </ul>
          <button v-if="invoices.length > INVOICES_SHOWN" type="button" class="mt-2 min-h-11 text-[14px] font-bold text-green-700" @click="allInvoices = !allInvoices">{{ allInvoices ? 'Voir moins' : `Voir les ${invoices.length} échéances` }}</button>
        </section>

        <template #side>
          <!-- 3. Les conditions et le contrat. -->
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 mb-2.5 text-[18px] font-bold">Conditions</h2>
            <DataMoneyLine :label="RENT_LABEL[lease.billing_frequency ?? 'monthly']" :value="formatFcfa(Number(lease.signed_rent))" />
            <DataMoneyLine :label="phase === 'terminated' ? 'Caution' : 'Caution, gardée par Ekaaro'" :value="formatFcfa(entry?.deposit ?? 0)" />
            <DataMoneyLine v-if="entry?.advance" label="Avance" :value="formatFcfa(entry.advance)" />
            <DataMoneyLine v-if="entry?.prepaid" label="Loyers payés d'avance" :value="formatFcfa(entry.prepaid)" />
            <DataMoneyLine :label="lease.entry_paid_at ? `Payé à l'entrée, le ${formatDate(lease.entry_paid_at)}` : 'À payer à l\'entrée'" :value="formatFcfa(entry?.total ?? 0)" total />
            <p class="mb-0 mt-3.5 text-[15px] text-[var(--text-secondary)]">
              <template v-if="lease.end_date">Du {{ formatDate(lease.start_date) }} au {{ formatDate(lease.end_date) }}</template><template v-else>À partir du {{ formatDate(lease.start_date) }}, sans date de fin</template> · préavis du locataire : {{ lease.notice_period ?? 3 }} mois
            </p>
            <button type="button" class="mt-3.5 flex min-h-14 w-full items-center gap-3 border-t border-sand-200 pt-3.5 text-left disabled:opacity-60" :disabled="doc.loadingKey.value === 'contract'" @click="openContract">
              <FileText class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
              <span class="min-w-0 flex-1 text-[15px] font-bold">Contrat de bail<span class="font-normal text-[var(--text-muted)]"> · modèle {{ contractTypeLabel(lease.contract_type).toLowerCase() }}</span></span>
              <span class="text-[14px] font-bold text-green-700">{{ doc.loadingKey.value === 'contract' ? 'Ouverture…' : 'Ouvrir' }}</span>
            </button>
          </section>

          <!-- 4. Les états des lieux, une fois le bail signé des deux côtés. -->
          <section v-if="!['draft', 'awaiting_tenant', 'cancelled_unpaid', 'withdrawn'].includes(phase)" class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 text-[18px] font-bold">États des lieux</h2>
            <button type="button" class="mt-1.5 flex min-h-14 w-full items-center gap-3 py-2.5 text-left disabled:opacity-60" :disabled="!inventoriesLoaded" @click="edlOpen = 'entry'">
              <ClipboardCheck class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block text-[15px] font-bold">Entrée</span>
                <span class="block text-[14px] text-[var(--text-muted)]">{{ entryInv ? `Mis à jour le ${formatDate(entryInv.updated_at)}` : 'À la remise des clés' }}</span>
              </span>
              <CoreBadge :tone="entryInv?.status === 'signed' ? 'ok' : entryInv ? 'warn' : 'neutral'">{{ !entryInv && phase === 'terminated' ? 'Non fait' : edlLabel(entryInv) }}</CoreBadge>
            </button>
            <button v-if="showExit" type="button" class="flex min-h-14 w-full items-center gap-3 border-t border-sand-200 py-2.5 text-left disabled:opacity-60" :disabled="!inventoriesLoaded" @click="edlOpen = 'exit'">
              <DoorOpen class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block text-[15px] font-bold">Sortie</span>
                <span class="block text-[14px] text-[var(--text-muted)]">{{ exitInv ? `Mis à jour le ${formatDate(exitInv.updated_at)}` : departure ? `Avant le ${formatDate(departure)}` : 'Au départ du locataire' }}</span>
              </span>
              <CoreBadge :tone="exitInv?.status === 'signed' ? 'ok' : exitInv ? 'warn' : 'neutral'">{{ edlLabel(exitInv) }}</CoreBadge>
            </button>
          </section>

          <!-- 5. Loyers impayés : les dossiers déjà demandés. -->
          <ProRecoveryList v-if="recovery?.dossiers.length" :dossiers="recovery.dossiers" :opening-id="doc.loadingKey.value" :error="recoveryError" @open="openRecovery" />
          <p v-else-if="recoveryFailed && overdueInvoices.length" class="m-0 text-[14px] text-[var(--text-muted)]">Les dossiers de recouvrement ne s'affichent pas pour le moment. <button type="button" class="font-bold text-green-700" @click="loadRecovery">Réessayer</button></p>
        </template>
      </DataColumns>

      <ProLeaseDraftModal v-if="editing" :lease="lease" :busy="busy" :error="actionError" @close="editing = false; actionError = ''" @submit="saveEdit" />
      <ProLeaseActionModal v-if="asking" :kind="asking" :tenant-name="tenantName" :busy="busy" :error="actionError" @close="asking = ''; actionError = ''" @confirm="decide">
        <button v-if="asking === 'send'" type="button" class="inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-green-700" @click="openContract">Relire le contrat <ExternalLink class="h-3.5 w-3.5" :stroke-width="1.9" aria-hidden="true" /></button>
        <template v-else-if="asking === 'terminate'">
          <p v-if="exitInv?.status !== 'signed'" class="mb-2.5 mt-0 rounded-md bg-warn-bg px-3.5 py-2.5 text-[14px] font-semibold text-warn-fg-deep">L'état des lieux de sortie n'est pas signé : sans lui, rien ne documente l'état du logement au départ.</p>
          <p class="m-0 text-[14px] text-[var(--text-muted)]">Ekaaro garde la caution. Une fois l'état des lieux de sortie signé, vous aurez 7 jours pour demander une retenue ; sinon, elle est rendue en entier.</p>
        </template>
      </ProLeaseActionModal>
      <ProEdlEditorModal
        v-if="edlOpen"
        :inventory="edlOpen === 'entry' ? entryInv : exitInv"
        :lease-id="lease.id"
        :type="edlOpen"
        :title="`${edlOpen === 'entry' ? 'Entrée' : 'Sortie'} — ${lease.unit?.name ?? 'logement'}`"
        :tenant-name="tenantName"
        @close="edlOpen = null"
        @saved="onInventorySaved"
      />
      <ProDepositClaimModal v-if="depositModal === 'claim' && deposit" :deposit="deposit" :tenant-name="depositTenant" :degradations="degradations" @close="depositModal = ''" @sent="onClaimed" />
      <ProRecoveryModal
        v-if="recoveryModal === 'ask' && recovery"
        :lease-id="lease.id"
        :tenant-name="tenantName"
        :invoices="overdueInvoices"
        :fee="recovery.fee"
        :previous-date="recovery.dossiers.find(d => d.status !== 'failed')?.created_at"
        @close="recoveryModal = ''"
        @requested="onRecoveryRequested"
        @recharge="onRecoveryRecharge"
      />
      <WalletRechargeModal
        :open="recoveryModal === 'recharge'"
        :initial-amount="missingForRecovery"
        done-label="Reprendre la demande"
        purpose="Crédité sur votre solde dès la confirmation, pour payer le dossier de recouvrement."
        @close="recharged => (recoveryModal = recharged ? 'ask' : '')"
      />
      <CoreConfirmModal
        v-if="depositModal === 'release' && deposit"
        title="Rendre toute la caution ?"
        :text="`${formatFcfa(deposit.deposit_amount)} arrivent tout de suite sur le solde de ${depositTenant}. Vous ne pourrez plus demander de retenue.`"
        confirm="Rendre la caution"
        keep="Annuler"
        tone="primary"
        :busy="busy"
        :error="actionError"
        @close="depositModal = ''; actionError = ''"
        @confirm="releaseDeposit"
      />
    </div>
  </div>
</template>
