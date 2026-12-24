<script setup lang="ts">
import { Banknote, Clock, Download, House, Percent, Receipt } from '@lucide/vue'
import type { LandlordStats } from '~/types/landlord'
import type { LandlordBookingSummary } from '~/types/landlordBookings'
import { DEFAULT_PERIOD, NO_PROPERTY, byMonth, countLabel, groupRows, inPeriod, ledgerTotals, matchRows, periodOptions, periodRange, rentCsv, rentCsvName, rentRows, rowStatus, sortRows, stayRows, type RentRow, type RowKind } from '~/utils/rentLedger'
import { downloadText } from '~/utils/download'
import { stayRange } from '~/utils/bookings'
import { displayName } from '~/utils/displayName'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

/**
 * Loyers et séjours du propriétaire : combien, quand, par qui. Période, type, bien et locataire
 * (gardés dans l'adresse) s'appliquent à tout ce qui suit, export compris. Tout vient des échéances
 * des baux et des séjours payés ; seule l'occupation, vraie aujourd'hui, vient des statistiques.
 *
 * Trois sections (`?vue=`) : Résumé (où j'en suis), Registre (retrouver un paiement), Rapport (pour
 * le comptable). Les filtres valent pour les deux premières et se gardent de l'une à l'autre.
 */
const route = useRoute()
const router = useRouter()
const leasesApi = useLeasesApi()
const bookingsApi = useLandlordBookingsApi()
const statsApi = useLandlordStatsApi()
const authUser = useAuthUser()
const now = new Date()
const text = (v: unknown) => (typeof v === 'string' ? v : '')

/** Un propriétaire peut aussi louer ailleurs : ses propres loyers ne sont pas des recettes. */
const block = useFetchBlock(async () => {
  const [leases] = await Promise.all([leasesApi.fetchMine(), loadStays()])
  return leases.filter(l => (l.tenant_id ?? l.tenant.id) !== authUser.value?.id)
})
const bookings = ref<LandlordBookingSummary[]>([])
/** Séjours en échec : la page le dit, un total amputé ne doit pas passer pour complet. */
const staysFailed = ref(false)
async function loadStays() {
  try {
    bookings.value = await bookingsApi.fetchMine()
    staysFailed.value = false
  } catch {
    staysFailed.value = true
  }
}
const stats = ref<LandlordStats | null>(null)
onMounted(() => {
  block.load()
  statsApi.fetchStats().then((s) => { stats.value = s }).catch(() => {})
})
const propertyNames = computed(() => new Map([
  ...block.items.value.flatMap(l => (l.property ? [[l.property.id, l.property.name] as const] : [])),
  ...(stats.value?.properties ?? []).map(p => [p.id, p.title] as const)
]))
const all = computed(() => sortRows([...rentRows(block.items.value), ...stayRows(bookings.value, propertyNames.value)]))
/** Le choix du type n'apparaît que s'il y a les deux. */
const bothKinds = computed(() => new Set(all.value.map(r => r.kind)).size > 1)
const hasStays = computed(() => all.value.some(r => r.kind === 'stay'))
const KINDS: Record<string, RowKind> = { loyers: 'rent', sejours: 'stay' }
const kind = computed<RowKind | ''>(() => (bothKinds.value && KINDS[text(route.query.type)]) || '')

/* ---- Sections ---- */
const VIEWS = [{ value: 'resume', label: 'Résumé' }, { value: 'registre', label: 'Registre' }, { value: 'rapport', label: 'Rapport' }]
const view = computed(() => VIEWS.some(v => v.value === route.query.vue) ? text(route.query.vue) : 'resume')
/** Ni loyer ni séjour : rien à résumer, à lister ni à remettre au comptable. */
const empty = computed(() => ['ready', 'empty'].includes(block.state.value) && !all.value.length && !staysFailed.value)

/* ---- Filtres, dans l'adresse ---- */
const periods = computed(() => periodOptions(all.value, now))
const period = computed(() => periods.value.some(p => p.value === text(route.query.periode)) ? text(route.query.periode) : DEFAULT_PERIOD)
const propertyOptions = computed(() => groupRows(all.value, 'property').map(g => ({ value: g.id, label: g.name })).sort((a, b) => a.label.localeCompare(b.label, 'fr')))
const propertyId = computed(() => propertyOptions.value.some(o => o.value === route.query.bien) ? text(route.query.bien) : '')
/** Les locataires du bien choisi seulement. */
const tenantOptions = computed(() => groupRows(matchRows(all.value, { propertyId: propertyId.value, tenantId: '' }), 'tenant').map(g => ({ value: g.id, label: g.name })).sort((a, b) => a.label.localeCompare(b.label, 'fr')))
const tenantId = computed(() => tenantOptions.value.some(o => o.value === route.query.locataire) ? text(route.query.locataire) : '')
const filtered = computed(() => !!propertyId.value || !!tenantId.value || !!kind.value || period.value !== DEFAULT_PERIOD)
function setQuery(patch: Record<string, string | undefined>) {
  expanded.value = false
  void router.replace({ query: { ...route.query, ...patch } })
}
const nameOf = (options: { value: string; label: string }[], id: string) => options.find(o => o.value === id)?.label ?? ''

/* ---- Ce qui est affiché ---- */
const range = computed(() => periodRange(period.value, now))
const matching = computed(() => matchRows(all.value, { propertyId: propertyId.value, tenantId: tenantId.value, kind: kind.value }))
const rows = computed(() => inPeriod(matching.value, range.value))
const totals = computed(() => ledgerTotals(rows.value))
/** Un retard plus ancien ne disparaît pas parce que la période est courte. */
const olderOverdue = computed(() => ledgerTotals(matching.value).overdue - totals.value.overdue)
const months = computed(() => byMonth(rows.value, range.value.months))

const occupancy = computed(() => {
  const s = stats.value
  if (!s || tenantId.value) return null
  const p = propertyId.value ? s.properties.find(x => x.id === propertyId.value) : s
  return p && p.totalUnits ? { occupied: p.occupiedUnits, total: p.totalUnits } : null
})

const by = ref<'property' | 'tenant'>('property')
const groups = computed(() => {
  const list = groupRows(rows.value, by.value).map(g => ({ ...g, place: '' }))
  if (by.value === 'tenant') return list
  // Un bien sans aucun loyer sur la période a sa place ici : c'est justement ce qu'on cherche.
  // Pas pour les séjours : la plupart des biens n'en proposent pas.
  const units = new Map((stats.value?.properties ?? []).map(p => [p.id, p]))
  const missing = tenantId.value || kind.value === 'stay' ? [] : [...units.values()].filter(p => (!propertyId.value || p.id === propertyId.value) && !list.some(g => g.id === p.id))
  return [...list, ...missing.map(p => ({ id: p.id, name: displayName(p.title), count: 'Aucun loyer ni séjour', place: '', ...ledgerTotals([]) }))]
    .map((g) => {
      const u = units.get(g.id)
      return { ...g, place: u?.totalUnits ? `${u.occupiedUnits} logement${u.occupiedUnits > 1 ? 's' : ''} occupé${u.occupiedUnits > 1 ? 's' : ''} sur ${u.totalUnits}` : '' }
    })
})
const canPick = (id: string) => (by.value === 'property' ? propertyOptions : tenantOptions).value.some(o => o.value === id)
function pick(id: string) {
  if (by.value === 'property') setQuery({ bien: propertyId.value === id ? undefined : id, locataire: undefined })
  else setQuery({ locataire: tenantId.value === id ? undefined : id })
}

/* ---- Registre ---- */
const SHOWN = 10
const expanded = ref(false)
const shown = computed(() => expanded.value ? rows.value : rows.value.slice(0, SHOWN))
const TONE = { paid: 'ok', overdue: 'danger', expected: 'warn' } as const
const shortDay = (iso: string) => frDate(`${iso}T12:00:00`, { day: 'numeric', month: 'short', year: 'numeric' })
function rowDetail(r: RentRow) {
  if (r.held) return `Dont ${formatFcfaShort(r.held)} retenus par Ekaaro`
  if (r.status !== 'paid' || r.kind === 'stay') return rowStatus(r)
  return r.paidOn && r.paidOn !== r.due ? `Payé, échéance du ${shortDay(r.due)}` : 'Payé'
}
function rowSubtitle(r: RentRow) {
  return [r.until ? `Séjour ${stayRange(r.due, r.until, now)}` : '', r.unit, r.property].filter(Boolean).join(' · ')
}
const tiles = computed(() => 2 + (kind.value === 'stay' ? 0 : 1) + (occupancy.value ? 1 : 0))
function exportCsv() {
  downloadText(rentCsv(rows.value), rentCsvName(period.value, kind.value ? text(route.query.type) : '', nameOf(propertyOptions.value, propertyId.value), nameOf(tenantOptions.value, tenantId.value)), 'text/csv;charset=utf-8')
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <FormsSegmentedControl v-if="!empty" class="mb-4.5" :model-value="view" :options="VIEWS" size="sm" role="group" aria-label="Section" @update:model-value="v => setQuery({ vue: v === 'resume' ? undefined : v })" />

    <!-- Gardé en mémoire : un PDF met jusqu'à 20 secondes, changer de section ne doit pas le perdre. -->
    <KeepAlive><ProAccountingReport v-if="view === 'rapport' && !empty" /></KeepAlive>

    <template v-if="view === 'rapport' && !empty" />
    <div v-else-if="block.state.value === 'loading' || block.state.value === 'idle'" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="110" :lines="1" />
      <DataSkeletonCard :height="280" :lines="2" />
    </div>
    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos loyers pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load()">Réessayer</button>
    </FeedbackAlertBanner>
    <FeedbackAlertBanner v-else-if="!all.length && staysFailed" tone="danger">
      Impossible de charger vos séjours pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="loadStays">Réessayer</button>
    </FeedbackAlertBanner>
    <ProEmptyPanel v-else-if="!all.length" :icon="Receipt" title="Vos loyers et vos séjours apparaîtront ici" text="Dès la première échéance d'un bail ou le premier séjour payé, vous verrez ce qui est reçu, ce qui manque, et vous pourrez tout exporter.">
      <CoreButton tone="secondary" @click="navigateTo('/pro/baux')">Voir mes baux</CoreButton>
    </ProEmptyPanel>

    <div v-else class="flex flex-col gap-4.5">
      <!-- Un seul rang de filtres, pour tout ce qui suit. -->
      <div class="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap" role="group" aria-label="Filtres">
        <FormsSelect label="Période" :model-value="period" :options="periods" class="max-sm:col-span-2 [&_select]:w-full sm:[&_select]:w-[190px]" @update:model-value="v => setQuery({ periode: v === DEFAULT_PERIOD ? undefined : v })" />
        <FormsSelect v-if="bothKinds" label="Type" :model-value="kind ? text(route.query.type) : ''" placeholder="Loyers et séjours" :options="[{ value: 'loyers', label: 'Loyers' }, { value: 'sejours', label: 'Séjours' }]" class="max-sm:col-span-2 [&_select]:w-full sm:[&_select]:w-[190px]" @update:model-value="v => setQuery({ type: v || undefined })" />
        <FormsSelect label="Bien" :model-value="propertyId" placeholder="Tous les biens" :options="propertyOptions" class="min-w-0 [&_select]:w-full sm:[&_select]:w-[210px]" @update:model-value="v => setQuery({ bien: v || undefined, locataire: undefined })" />
        <FormsSelect label="Locataire" :model-value="tenantId" placeholder="Tous" :options="tenantOptions" class="min-w-0 [&_select]:w-full sm:[&_select]:w-[210px]" @update:model-value="v => setQuery({ locataire: v || undefined })" />
        <button v-if="filtered" type="button" class="min-h-12 px-2 text-left text-[15px] font-bold text-green-700 max-sm:col-span-2" @click="setQuery({ periode: undefined, type: undefined, bien: undefined, locataire: undefined })">Effacer les filtres</button>
      </div>

      <FeedbackAlertBanner v-if="staysFailed" tone="warn">
        Vos séjours n'ont pas pu se charger : seuls les loyers sont comptés.
        <button type="button" class="ml-1 font-bold underline" @click="loadStays">Réessayer</button>
      </FeedbackAlertBanner>

      <div v-if="view === 'resume'" class="grid grid-cols-2 gap-3" :class="tiles === 4 ? 'xl:grid-cols-4' : tiles === 3 ? 'xl:grid-cols-3' : ''">
        <DataStatTile class="max-sm:col-span-2" :label="kind === 'stay' ? 'Séjours reçus' : kind || !hasStays ? 'Loyers reçus' : 'Reçu'" :value="formatFcfaShort(totals.received).replace(' F', '')" unit="FCFA" :icon="Banknote" tone="green" :hint="kind === 'stay' ? 'Réductions et parrainages déduits' : totals.expected ? `Et ${formatFcfaShort(totals.expected)} attendus` : undefined" />
        <!-- Un séjour est payé d'avance : jamais en retard, mais une part peut être retenue. -->
        <DataStatTile v-if="kind === 'stay'" class="max-sm:col-span-2" label="Retenu par Ekaaro" :value="formatFcfaShort(totals.expected).replace(' F', '')" unit="FCFA" :icon="Clock" tone="sand" :hint="totals.expected ? 'Versé après le départ' : 'Rien de retenu'" />
        <DataStatTile v-else class="max-sm:col-span-2" label="En retard" :value="formatFcfaShort(totals.overdue).replace(' F', '')" unit="FCFA" :icon="Clock" tone="clay" :hint="olderOverdue > 0 ? `Et ${formatFcfaShort(olderOverdue)} hors de cette période` : totals.overdueCount ? `${totals.overdueCount} loyer${totals.overdueCount > 1 ? 's' : ''}` : 'Aucun retard'" />
        <DataStatTile v-if="kind !== 'stay'" label="Part reçue" :value="totals.rate === null ? '—' : `${totals.rate} %`" :class="occupancy ? '' : 'max-sm:col-span-2'" :icon="Percent" tone="sky" :hint="totals.rate === null ? 'Rien à recevoir sur cette période' : 'Des loyers échus'" />
        <DataStatTile v-if="occupancy" :class="kind === 'stay' ? 'max-sm:col-span-2' : ''" label="Occupation" :value="`${occupancy.occupied} sur ${occupancy.total}`" :icon="House" tone="sand" hint="Logements loués aujourd'hui" />
      </div>

      <DataColumns v-if="view === 'resume'">
        <ProRentChart v-if="months.length > 1" :months="months" />
        <section v-else class="rounded-card bg-white p-5 shadow-soft sm:p-6">
          <h2 class="m-0 text-[17px] font-bold">Mois par mois</h2>
          <p class="mb-0 mt-2 text-[15px] text-[var(--text-muted)]">Choisissez une période plus longue pour comparer les mois.</p>
        </section>
        <template #side>
          <section class="rounded-card bg-white px-5 pb-2 pt-5 shadow-soft sm:px-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="m-0 text-[17px] font-bold">Répartition</h2>
              <FormsSegmentedControl :model-value="by" size="sm" role="group" aria-label="Répartir par" :options="[{ value: 'property', label: 'Par bien' }, { value: 'tenant', label: 'Par locataire' }]" @update:model-value="v => by = v as typeof by" />
            </div>
            <ul v-if="groups.length" class="m-0 mt-2 list-none p-0">
              <li v-for="g in groups" :key="g.id" class="border-b border-sand-200 last:border-b-0">
                <component :is="canPick(g.id) ? 'button' : 'div'" :type="canPick(g.id) ? 'button' : undefined" class="flex w-full items-start justify-between gap-4 py-3 text-left" :class="canPick(g.id) ? 'group' : ''" :aria-pressed="canPick(g.id) ? g.id === (by === 'property' ? propertyId : tenantId) : undefined" @click="canPick(g.id) && pick(g.id)">
                  <span class="min-w-0">
                    <span class="block text-[15px] font-bold [overflow-wrap:anywhere] group-hover:text-green-700">{{ g.name }}</span>
                    <span class="mt-0.5 block text-[14px] text-[var(--text-muted)]">{{ g.place || (g.id === NO_PROPERTY ? 'Loyers passés' : g.count) }}</span>
                  </span>
                  <span class="flex-none text-right">
                    <span class="block text-[15px] font-bold tabular-nums">{{ formatFcfaShort(g.received) }}</span>
                    <span v-if="g.overdue" class="mt-0.5 block text-[14px] tabular-nums text-danger-fg">{{ formatFcfaShort(g.overdue) }} en retard</span>
                    <span v-else-if="!g.received" class="mt-0.5 block text-[14px] text-[var(--text-muted)]">Rien reçu</span>
                  </span>
                </component>
              </li>
            </ul>
            <p v-else class="mb-4 mt-3 text-[15px] text-[var(--text-muted)]">Rien sur cette période.</p>
          </section>
        </template>
      </DataColumns>

      <section v-else class="rounded-card bg-white px-5 pb-2 pt-5 shadow-soft sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="m-0 text-[17px] font-bold">Registre</h2>
            <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">{{ rows.length ? `${countLabel(rows)}, ${formatFcfaShort(totals.received)} reçus` : 'Rien sur cette période' }}</p>
          </div>
          <CoreButton size="sm" tone="secondary" :disabled="!rows.length" @click="exportCsv"><span class="inline-flex items-center gap-1.5"><Download class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Exporter pour Excel</span></CoreButton>
        </div>
        <ul v-if="rows.length" class="m-0 mt-1 list-none p-0">
          <DataListRow v-for="r in shown" :key="r.id" :to="r.to" :title="r.tenant" :subtitle="rowSubtitle(r)">
            <template #lead><DataDateTile :date="r.day" :muted="r.status !== 'paid'" /></template>
            <DataRowState :tone="TONE[r.status]" :text="formatFcfaShort(r.amount)" :detail="rowDetail(r)" />
          </DataListRow>
        </ul>
        <p v-else class="mb-4 mt-3 text-[15px] text-[var(--text-muted)]">Rien ne correspond à ces filtres.</p>
        <button v-if="rows.length > SHOWN" type="button" class="min-h-12 text-[15px] font-bold text-green-700" @click="expanded = !expanded">{{ expanded ? 'Voir moins' : `Voir les ${rows.length} lignes` }}</button>
      </section>

      <p class="m-0 text-[14px] leading-[1.55] text-[var(--text-muted)]">Un loyer ou un séjour payé est rangé au jour de son paiement. La caution et l'avance ne sont pas comprises.</p>
    </div>
  </div>
</template>
