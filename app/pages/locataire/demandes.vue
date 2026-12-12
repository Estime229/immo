<script setup lang="ts">
import { ChevronRight, Megaphone, Plus, X } from '@lucide/vue'
import type { HousingRequestSummary } from '~/types/tenant'
import { REQUEST_FREQUENCY_LABEL } from '~/utils/housingRequest'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'locataire' })

const route = useRoute()
const router = useRouter()
const housingRequestsApi = useHousingRequestsApi()
const block = useFetchBlock(() => housingRequestsApi.fetchMine())
/** `?request=<id>` ouvre directement la demande (lien des notifications « Un propriétaire a répondu » et du tableau de bord). */
onMounted(async () => {
  openCreateFromQuery()
  await block.load()
  openFromQuery()
})
/** `?nouvelle=1` (recherche sans résultat) ouvre directement le formulaire, une seule fois. */
function openCreateFromQuery() {
  if (route.query.nouvelle !== '1') return
  showCreate.value = true
  const query = { ...route.query }
  delete query.nouvelle
  void router.replace({ query })
}
watch(() => route.query.request, async () => {
  await block.load()
  openFromQuery()
})
function openFromQuery() {
  const wanted = String(route.query.request ?? '')
  if (wanted) selected.value = block.items.value.find(r => r.id === wanted) ?? null
}

const showCreate = ref(false)
const selected = ref<HousingRequestSummary | null>(null)

function criteriaLine(r: HousingRequestSummary) {
  return [r.desired_billing_frequency ? REQUEST_FREQUENCY_LABEL[r.desired_billing_frequency] : '', r.neighborhood?.name, r.city?.name].filter(Boolean).join(' · ')
}

function formatDate(iso: string) {
  return frDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
}
function formatBudget(r: HousingRequestSummary) {
  if (!r.budget_min && !r.budget_max) return 'Budget non précisé'
  if (r.budget_min && r.budget_max) return `${formatFcfaShort(Number(r.budget_min))} – ${formatFcfaShort(Number(r.budget_max))}`
  return formatFcfaShort(Number(r.budget_min ?? r.budget_max))
}

const flash = ref('')
function onClosed() {
  selected.value = null
  flash.value = "Demande fermée : elle n'apparaît plus aux propriétaires. Vos conversations restent dans vos messages."
  block.load()
}
function onCreated() {
  showCreate.value = false
  flash.value = 'Demande publiée : les propriétaires peuvent maintenant vous proposer un logement.'
  block.load()
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 max-w-[520px] text-[15px] text-[var(--text-muted)]">Décrivez ce que vous cherchez : les propriétaires qui ont un logement correspondant vous répondent par message.</p>
      <CoreButton @click="showCreate = true"><span class="inline-flex items-center gap-1.5"><Plus class="h-4 w-4" :stroke-width="2.2" />Publier une demande</span></CoreButton>
    </div>

    <div v-if="flash" class="mb-4.5 flex items-start gap-3 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">
      <p class="m-0 flex-1">{{ flash }}</p>
      <button type="button" aria-label="Masquer" class="flex-none text-green-900/70 hover:text-green-900" @click="flash = ''"><X class="h-4 w-4" :stroke-width="1.9" /></button>
    </div>

    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="grid grid-cols-1 gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="140" :lines="0" />
    </div>

    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos demandes pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>

    <!-- Bouton secondaire : « Publier une demande » est déjà le bouton plein de l'en-tête. -->
    <FeedbackEmptyState
      v-else-if="block.state.value === 'empty'"
      :icon="Megaphone"
      title="Aucune demande de logement publiée"
      description="Publiez ce que vous cherchez (ville, budget, séjour ou location) : chaque réponse d'un propriétaire ouvre une conversation."
      action-label="Publier une demande"
      action-tone="secondary"
      @action="showCreate = true"
    />

    <div v-else class="grid grid-cols-1 gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
      <button
        v-for="r in block.items.value"
        :key="r.id"
        type="button"
        class="group flex flex-col rounded-card bg-white shadow-soft p-5.5 text-left transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-0.5 hover:shadow-raised"
        @click="selected = r"
      >
        <div class="flex items-center justify-between gap-2.5">
          <CoreBadge :tone="r.status === 'open' ? 'ok' : 'neutral'">{{ r.status === 'open' ? 'Ouverte' : 'Fermée' }}</CoreBadge>
          <span class="text-[14px] font-bold text-[var(--text-secondary)]" :class="{ 'font-mono': r.budget_min || r.budget_max }">{{ formatBudget(r) }}</span>
        </div>
        <p v-if="criteriaLine(r)" class="mb-0 mt-3 text-[13px] font-semibold text-[var(--text-faint)]">{{ criteriaLine(r) }}</p>
        <p class="mb-0 mt-1.5 line-clamp-3 flex-1 text-[15px] leading-[1.55] text-[var(--text-primary)] [overflow-wrap:anywhere]">«&nbsp;{{ r.description }}&nbsp;»</p>
        <div class="mt-3.5 flex items-center justify-between border-t border-sand-200 pt-3">
          <span class="font-mono text-[13px] text-[var(--text-faint)]">{{ r.status === 'closed' && r.closed_at ? `Fermée le ${formatDate(r.closed_at)}` : formatDate(r.created_at) }}</span>
          <span class="inline-flex items-center gap-1 text-[14px] font-bold" :class="r.response_count ? 'text-green-700' : 'text-[var(--text-muted)]'">
            {{ r.response_count }} réponse{{ r.response_count > 1 ? 's' : '' }}
            <ChevronRight class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" :stroke-width="1.9" />
          </span>
        </div>
      </button>
    </div>

    <TenantHousingRequestDetailModal v-if="selected" :request="selected" @close="selected = null" @closed="onClosed" />
    <TenantHousingRequestModal v-if="showCreate" @close="showCreate = false" @created="onCreated" />
  </div>
</template>
