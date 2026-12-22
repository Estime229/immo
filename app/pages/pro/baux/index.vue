<script setup lang="ts">
import { ChevronRight, FileText, MessageSquare, Plus } from '@lucide/vue'
import type { LeaseSummary } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { cancelUnpaidState, leasePhase, LEASE_PHASE_LABEL, LEASE_PHASE_TONE, noticeDepartureDate, RENT_SUFFIX } from '~/utils/leases'
import { overdueSummary } from '~/utils/leaseOverdue'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

const leasesApi = useLeasesApi()
const authUser = useAuthUser()
/** Côté pro, seulement les baux où l'on n'est pas le locataire (un propriétaire peut aussi louer ailleurs). */
const block = useFetchBlock(async () => (await leasesApi.fetchMine()).filter(l => (l.tenant_id ?? l.tenant.id) !== authUser.value?.id))
onMounted(block.load)
onMounted(() => useLandlordBauxBadge().markAllSeen())

const ACCENT: Record<string, string> = {
  draft: 'border-l-[var(--border-default)]',
  awaiting_tenant: 'border-l-clay-500',
  awaiting_entry: 'border-l-clay-500',
  active: 'border-l-green-600',
  notice: 'border-l-clay-500',
  terminated: 'border-l-[var(--border-default)]',
  cancelled_unpaid: 'border-l-[var(--border-default)]',
  withdrawn: 'border-l-[var(--border-default)]',
  inconsistent: 'border-l-danger-fg'
}

/* ---- Onglets, gardés dans l'URL (?onglet=termines) ---- */
const route = useRoute()
const router = useRouter()
const tab = ref<'current' | 'closed'>(route.query.onglet === 'termines' ? 'closed' : 'current')
watch(tab, t => router.replace({ query: { ...route.query, onglet: t === 'closed' ? 'termines' : undefined } }))
watch(() => route.query.onglet, v => { tab.value = v === 'termines' ? 'closed' : 'current' })
const tabModel = computed({ get: () => tab.value as string, set: (v: string) => { tab.value = v === 'closed' ? 'closed' : 'current' } })
const closedPhases = ['terminated', 'cancelled_unpaid', 'withdrawn']
const current = computed(() => block.items.value.filter(l => !closedPhases.includes(leasePhase(l))))
const closed = computed(() => block.items.value.filter(l => closedPhases.includes(leasePhase(l))))
const shown = computed(() => (tab.value === 'current' ? current.value : closed.value))
const tabs = computed(() => [
  { value: 'current', label: `En cours · ${current.value.length}` },
  { value: 'closed', label: `Terminées · ${closed.value.length}` }
])

function tenantName(l: LeaseSummary) {
  return `${l.tenant.first_name ?? ''} ${l.tenant.last_name ?? ''}`.trim() || 'Locataire'
}
/** « du … au … », ou sans date de fin « depuis le … » (déjà commencé) / « à partir du … ». */
function periodLine(l: { start_date: string; end_date?: string | null }) {
  if (l.end_date) return `du ${fmtDate(l.start_date)} au ${fmtDate(l.end_date)}`
  return l.start_date.slice(0, 10) <= new Date().toISOString().slice(0, 10) ? `depuis le ${fmtDate(l.start_date)}` : `à partir du ${fmtDate(l.start_date)}`
}
function fmtDate(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * Bail actif avec des échéances en retard : combien, et le total dû. Avant, la
 * ligne disait seulement « Une échéance est en retard. », sans montant, et il
 * fallait ouvrir le bail pour savoir s'il manquait un loyer ou trois.
 */
function overdueOf(l: LeaseSummary): { count: number; total: number } | null {
  // Préavis compris : le bail court jusqu'au départ, ses loyers restent dus.
  if (!['active', 'notice'].includes(leasePhase(l))) return null
  const s = overdueSummary(l.invoices)
  return s.count ? s : null
}
function overdueLine(l: LeaseSummary): string {
  const o = overdueOf(l)
  return o ? `${o.count} échéance${o.count > 1 ? 's' : ''} en retard · total dû ${formatFcfa(o.total)}` : ''
}

/**
 * « Écrire au locataire » : même mécanisme que sur les séjours (pro/reservations) —
 * la conversation existante sur ce logement est rouverte, sinon créée. Pas de relance
 * automatique côté API : c'est au propriétaire d'écrire, avec ses mots.
 */
const messagingApi = useMessagingApi()
const contactingId = ref<string | null>(null)
const contactError = ref<{ id: string; message: string } | null>(null)
async function contactTenant(l: LeaseSummary) {
  const tenantId = l.tenant_id ?? l.tenant.id
  if (!l.unit?.id || !tenantId) return
  contactingId.value = l.id
  contactError.value = null
  try {
    const conv = await messagingApi.openConversation(l.unit.id, tenantId)
    await navigateTo(`/pro/messages?conversation=${conv.id}`)
  } catch (e) {
    contactError.value = { id: l.id, message: e instanceof ApiRequestError ? errorText(e.mapped, "Impossible d'ouvrir la conversation.") : "Impossible d'ouvrir la conversation." }
  } finally {
    contactingId.value = null
  }
}

/** Ce que le propriétaire doit savoir ou faire, en une ligne. */
function nextLine(l: LeaseSummary): string {
  switch (leasePhase(l)) {
    case 'draft': return 'À relire puis envoyer au locataire.'
    case 'awaiting_tenant': return 'Envoyé — en attente de la signature du locataire.'
    case 'awaiting_entry': {
      const u = cancelUnpaidState(l)
      return u?.allowed ? "Caution et avance toujours impayées après 72 h : vous pouvez annuler le bail." : `Caution et avance non payées${u ? ` — bail annulable dans ${u.hoursLeft} h si rien ne bouge` : ''}.`
    }
    case 'notice': {
      const d = noticeDepartureDate(l)
      return d ? `Départ prévu le ${fmtDate(d)} : préparez l'état des lieux de sortie.` : 'Préavis donné.'
    }
    case 'active': {
      // Le retard a sa propre ligne, chiffrée, avec le bouton pour écrire au locataire (voir `overdueOf`).
      if (overdueOf(l)) return ''
      return l.next_billing_date ? `Prochaine échéance le ${fmtDate(l.next_billing_date)}.` : 'Bail en cours.'
    }
    case 'terminated': return l.end_date ? `Terminé le ${fmtDate(l.end_date)}.` : 'Terminé.'
    case 'cancelled_unpaid': return "Annulé : la caution et l'avance n'ont pas été payées."
    case 'withdrawn': return 'Annulé avant la signature du locataire.'
    case 'inconsistent': return 'Statut incohérent — contactez le support.'
  }
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="block.state.value === 'loading'" class="flex flex-col gap-3.5">
      <DataSkeletonCard v-for="i in 2" :key="i" :height="110" :lines="1" />
    </div>

    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos locations pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="block.state.value === 'empty'" :icon="FileText" title="Aucune location pour l'instant" text="Après une visite ou une candidature retenue, créez le bail : le locataire le signe en ligne, paie la caution et l'avance, et les loyers sont suivis ici.">
      <NuxtLink to="/pro/baux/nouveau" class="inline-flex items-center gap-1.5 rounded-md bg-[image:var(--action-primary)] px-5 py-3 text-[15px] font-bold text-white shadow-action"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un bail</NuxtLink>
    </ProEmptyPanel>

    <template v-else>
      <div class="mb-4.5 flex flex-wrap items-center gap-2.5">
        <FormsSegmentedControl v-model="tabModel" :options="tabs" size="sm" />
        <NuxtLink to="/pro/baux/nouveau" class="ml-auto inline-flex items-center gap-1.5 rounded-pill bg-[image:var(--action-primary)] px-4 py-[9px] text-[14px] font-bold text-white shadow-action"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un bail</NuxtLink>
      </div>

      <p v-if="!shown.length" class="rounded-md border border-dashed border-[var(--border-default)] bg-white px-4 py-10 text-center text-[15px] text-[var(--text-muted)]">
        {{ tab === 'current' ? 'Aucune location en cours : les locations terminées sont dans l\'autre onglet.' : 'Aucune location terminée pour l\'instant.' }}
      </p>

      <!-- Carte entière cliquable par le lien étiré du nom (after:inset-0) : un <button> ne peut pas
      vivre dans un <a>, et « Écrire au locataire » doit rester un bouton à part (relative z-10). -->
      <article
        v-for="l in shown"
        :key="l.id"
        class="group relative mb-3.5 rounded-card border-l-4 bg-white p-5 shadow-soft transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-lift"
        :class="ACCENT[leasePhase(l)]"
        data-testid="lease-card"
      >
        <div class="flex items-center gap-3.5">
          <CoreAvatar :name="tenantName(l)" :size="40" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <NuxtLink :to="`/pro/baux/${l.id}`" class="m-0 text-[16px] font-bold tracking-[-.01em] after:absolute after:inset-0 after:rounded-2xl group-hover:text-green-700">{{ tenantName(l) }}</NuxtLink>
              <CoreBadge :tone="LEASE_PHASE_TONE[leasePhase(l)]">{{ LEASE_PHASE_LABEL[leasePhase(l)] }}</CoreBadge>
            </div>
            <p class="mb-0 mt-1 text-[13px] text-[var(--text-faint)]">
              {{ l.unit?.name ?? 'Logement supprimé' }}<template v-if="l.property"> · {{ l.property.name }}</template> · <span class="font-mono">{{ formatFcfa(Number(l.signed_rent)) }} {{ RENT_SUFFIX[l.billing_frequency ?? 'monthly'] }}</span> · {{ periodLine(l) }}
            </p>
            <p v-if="nextLine(l)" class="mb-0 mt-1.5 text-[15px] font-semibold text-[var(--text-secondary)]">{{ nextLine(l) }}</p>
            <div v-if="overdueLine(l)" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p class="m-0 text-[15px] font-semibold text-danger-fg">{{ overdueLine(l) }}</p>
              <CoreButton
                v-if="l.unit"
                size="sm"
                tone="secondary"
                class="relative z-10 inline-flex items-center gap-1.5"
                :disabled="contactingId === l.id"
                @click="contactTenant(l)"
              >
                <MessageSquare class="h-3.5 w-3.5" :stroke-width="1.9" />{{ contactingId === l.id ? 'Ouverture…' : 'Écrire au locataire' }}
              </CoreButton>
            </div>
            <p v-if="contactError?.id === l.id" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ contactError?.message }}</p>
          </div>
          <ChevronRight class="h-5 w-5 flex-none text-[var(--text-faint)]" :stroke-width="1.9" />
        </div>
      </article>
    </template>
  </div>
</template>
