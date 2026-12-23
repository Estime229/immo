<script setup lang="ts">
import { Building2, ChevronDown, Download, Landmark, Pencil, Plus, Trash2, Undo2, X } from '@lucide/vue'
import type { TaxDeadline, TaxDocumentKind, TaxDossier, TaxEntry, TaxEntryKind, TaxItem, TaxProfile } from '~/types/tax'
import { ENTRY_LABELS, deadlineHelp, documentOf, groupDeadlines, hasStarted, percent, taxRemaining, taxSuggestions, taxText, taxYearFromQuery, taxYears, tfuOrigin, type TaxSuggestion } from '~/utils/tax'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

/**
 * Impôt sur les loyers et taxe foncière : combien, et quand. L'API estime et rappelle ; elle ne
 * déclare et ne paie rien. Rien n'est compté sans l'accord du propriétaire, et une date passée est
 * une information, jamais une menace. Année dans l'adresse (`?annee=`).
 */
const route = useRoute()
const taxApi = useTaxApi()
const doc = useOpenDocument()
const now = new Date()
const years = taxYears(now.getFullYear())
const year = computed(() => taxYearFromQuery(route.query.annee, now.getFullYear()))
function setYear(value: string | number) {
  void navigateTo({ query: { ...route.query, annee: String(value) } }, { replace: true })
}

const dossier = ref<TaxDossier | null>(null)
const profile = ref<TaxProfile | null>(null)
const state = ref<'loading' | 'error' | 'success'>('loading')
let ticket = 0
async function load(quiet = false) {
  const mine = ++ticket
  if (!quiet) state.value = 'loading'
  // Les réglages ne servent qu'aux rappels : leur échec n'empêche pas de voir les montants.
  const [d, p] = await Promise.allSettled([taxApi.fetchDossier(year.value), taxApi.fetchProfile()])
  if (mine !== ticket) return
  profile.value = p.status === 'fulfilled' ? p.value : null
  if (d.status === 'fulfilled') {
    dossier.value = d.value
    state.value = 'success'
  } else if (!quiet) {
    state.value = 'error'
  } else {
    flash.value = `${flash.value} Rechargez la page pour voir les nouveaux montants.`
  }
}
onMounted(() => load())
watch(year, () => {
  flash.value = ''
  void load()
})

const items = computed(() => dossier.value?.items ?? [])
const included = computed(() => items.value.filter(i => i.included))
const started = computed(() => !!dossier.value && hasStarted(dossier.value))
const remaining = computed(() => dossier.value && taxRemaining(dossier.value))
const deadlines = computed(() => groupDeadlines(dossier.value?.deadlines ?? []))
const suggestions = computed(() => dossier.value ? taxSuggestions(dossier.value) : [])
/** L'avis reçu se corrige dans la fenêtre de son bien : il n'est pas répété ici. */
const entries = computed(() => (dossier.value?.manual_entries ?? []).filter(e => e.kind !== 'tfu_notice'))
const knownTenants = computed(() => (dossier.value?.tenants ?? []).filter(t => t.included && t.tenant_id))
/** En janvier et février, la déclaration à remettre porte sur l'année d'avant. */
const previousYearHint = computed(() => now.getMonth() < 2 && year.value === now.getFullYear() && years.includes(year.value - 1))

const fmtDay = (iso: string) => frDate(iso.length > 10 ? iso : `${iso}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })
/** Montant qui ne se coupe pas en fin de ligne. */
const tight = (n: number) => formatFcfaShort(n).replace(/ /g, '\u00a0')
function itemSubtitle(i: TaxItem) {
  const rent = i.collected_rent + i.manual_rent
  return [i.city_name, rent ? `${tight(rent)} de loyers` : 'aucun loyer reçu'].filter(Boolean).join(' · ').replace(/^a/, 'A')
}
/** Montant attendu à une date : seulement pour les acomptes, seuls calculés par l'API. */
function deadlineAmount(d: TaxDeadline): string {
  const n = dossier.value?.irf?.installments.amount ?? 0
  return d.code.startsWith('irf_installment') && n > 0 ? `Environ ${formatFcfaShort(n)}` : ''
}
function deadlineMenu(d: TaxDeadline) {
  const kind = documentOf(d.code)
  return [
    ...(kind ? [{ key: 'document', label: 'Ouvrir le document', icon: Download }] : []),
    ...(d.status === 'done' ? [{ key: 'undo', label: "Ce n'est pas fait", icon: Undo2 }] : [])
  ]
}

/* ---- Fenêtres ---- */
const flash = ref('')
const choosing = ref(false)
const settingsOpen = ref(false)
const tenantsOpen = ref(false)
const editingItem = ref<TaxItem | null>(null)
const marking = ref<TaxDeadline | null>(null)
const entryForm = ref<{ entry: TaxEntry | null; kinds: TaxEntryKind[] } | null>(null)
const PAYMENTS: TaxEntryKind[] = ['irf_paid', 'tfu_paid']
const EXTRAS: TaxEntryKind[] = ['rent_income', 'withholding', 'tfu_paid_by_tenant', 'irf_paid', 'tfu_paid']

function closeAll() {
  choosing.value = settingsOpen.value = tenantsOpen.value = false
  editingItem.value = marking.value = entryForm.value = null
}
async function onSaved(message: string) {
  closeAll()
  flash.value = message
  await load(true)
}
function follow(s: TaxSuggestion) {
  if (s.open === 'settings') settingsOpen.value = true
  else if (s.open === 'tenants') tenantsOpen.value = true
  else editingItem.value = items.value.find(i => i.key === s.itemKey) ?? null
}

const { request, busy, error, ask, close, confirm } = useConfirmAction()
function askInclude(i: TaxItem, on: boolean) {
  ask({
    title: on ? `Compter «\u00a0${i.name}\u00a0» ?` : `Ne plus compter «\u00a0${i.name}\u00a0» ?`,
    text: on
      ? 'Ses loyers et sa taxe foncière entrent dans l\'estimation. Un bien déclaré paie la taxe foncière chaque année, même vide.'
      : "Ses loyers et sa taxe foncière sortent de l'estimation. Vos réglages sont gardés.",
    confirm: on ? 'Compter ce bien' : 'Ne plus compter',
    keep: 'Annuler',
    tone: 'primary',
    fallback: "L'enregistrement a échoué. Réessayez.",
    run: async () => {
      await taxApi.updateItem(i, { included: on })
      await onSaved(on ? `«\u00a0${i.name}\u00a0» est compté.` : `«\u00a0${i.name}\u00a0» n'est plus compté.`)
    }
  })
}
function onEntryMenu(e: TaxEntry, key: string) {
  if (key === 'edit') entryForm.value = { entry: e, kinds: [e.kind] }
  else ask({
    title: 'Supprimer ce montant ?',
    text: `${ENTRY_LABELS[e.kind]}, ${formatFcfa(e.amount)}. L'estimation sera recalculée sans lui.`,
    confirm: 'Supprimer',
    fallback: 'La suppression a échoué. Réessayez.',
    run: async () => {
      await taxApi.deleteEntry(e.id)
      await onSaved('Montant supprimé.')
    }
  })
}
function onDeadlineMenu(d: TaxDeadline, key: string) {
  if (key === 'document') void openDocument(documentOf(d.code)!)
  else ask({
    title: 'Remettre cette date à faire ?',
    text: "Un montant payé déjà ajouté reste compté : supprimez-le dans «\u00a0Montants ajoutés\u00a0» s'il est faux.",
    confirm: 'Remettre à faire',
    keep: 'Annuler',
    tone: 'primary',
    fallback: "L'enregistrement a échoué. Réessayez.",
    run: async () => {
      await taxApi.markDeadline(d.code, { year: year.value, done: false })
      await onSaved('Date remise à faire.')
    }
  })
}

/* ---- Documents ---- */
const DOCUMENTS: { kind: TaxDocumentKind; title: string; text: string }[] = [
  { kind: 'rent-statement', title: 'Déclaration annuelle des loyers', text: 'Vos locataires et les loyers reçus' },
  { kind: 'premises-statement', title: 'Déclaration des locaux', text: 'Vos logements loués, occupés ou vides' }
]
const docError = ref('')
async function openDocument(kind: TaxDocumentKind) {
  docError.value = ''
  const url = taxApi.documentUrl(kind, year.value)
  try {
    docError.value = (await doc.open(kind, url, url)) ?? ''
  } catch {
    docError.value = 'Ce document est momentanément indisponible.'
  }
}

const CARD = 'rounded-card bg-white px-4 pb-1 pt-5 shadow-soft sm:px-5.5'
const LINK = 'inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-green-700'
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="years.length > 1" class="mb-4.5">
      <FormsSegmentedControl :model-value="String(year)" size="sm" role="group" aria-label="Année" :options="years.map(String)" @update:model-value="setYear" />
    </div>

    <div v-if="state === 'loading'" class="flex flex-col gap-4.5">
      <DataSkeletonCard :height="190" :lines="2" />
      <DataSkeletonCard v-for="i in 2" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error' || !dossier" tone="danger">
      Impossible de charger vos impôts pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load()">Réessayer</button>
    </FeedbackAlertBanner>

    <ProEmptyPanel v-else-if="!items.length && !started" :icon="Building2" title="Ajoutez d'abord un bien" text="Ekaaro estimera ensuite l'impôt sur vos loyers et votre taxe foncière.">
      <CoreButton @click="navigateTo('/pro/biens/ajouter')">Ajouter un bien</CoreButton>
    </ProEmptyPanel>

    <template v-else>
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>
      <FeedbackAlertBanner v-if="previousYearHint" tone="info" class="mb-4.5" :action-label="`Voir ${year - 1}`" @action="setYear(year - 1)">
        La déclaration des loyers de {{ year - 1 }} se remet avant le 10 février.
      </FeedbackAlertBanner>
      <FeedbackAlertBanner v-if="!dossier.rule_set" tone="info" class="mb-4.5">
        Les taux de {{ year }} ne sont pas encore connus : aucun montant ne peut être estimé. Vous pouvez déjà préparer vos biens.
      </FeedbackAlertBanner>

      <!-- Rien de compté : une seule chose à faire. -->
      <section v-if="!started" class="rounded-card bg-white px-5 py-9 text-center shadow-soft sm:px-8 sm:py-12">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-pill bg-green-50 text-green-700"><Landmark class="h-6 w-6" :stroke-width="1.9" aria-hidden="true" /></span>
        <h2 class="mb-0 mt-4 text-[22px] font-extrabold">Combien d'impôts sur vos loyers&nbsp;?</h2>
        <p class="mx-auto mb-0 mt-2 max-w-[520px] text-[16px] leading-[1.6] text-[var(--text-secondary)]">Choisissez les biens à compter : Ekaaro estime ce que vous devez, vous rappelle les dates et prépare vos déclarations.</p>
        <CoreButton class="mt-5" size="lg" @click="choosing = true">Choisir mes biens</CoreButton>
        <p class="mx-auto mb-0 mt-4 max-w-[520px] text-[14px] text-[var(--text-muted)]">C'est facultatif. Ekaaro ne transmet rien aux impôts.</p>
      </section>

      <DataColumns v-else>
        <!-- Combien -->
        <section class="rounded-card bg-white p-5 shadow-soft sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-x-5 gap-y-4">
            <div class="min-w-0">
              <h2 class="m-0 text-[15px] font-bold text-[var(--text-muted)]">Reste à payer pour {{ year }}, {{ dossier.tfu?.unknown_items ? 'au moins' : 'environ' }}</h2>
              <p class="mb-0 mt-1 text-[34px] font-extrabold leading-tight tracking-[-.02em]">{{ remaining === null ? 'Pas encore connu' : formatFcfa(remaining) }}</p>
            </div>
            <CoreButton @click="entryForm = { entry: null, kinds: PAYMENTS }">J'ai payé</CoreButton>
          </div>
          <template v-if="dossier.irf && dossier.tfu">
            <dl class="mb-0 mt-5 grid gap-x-8 gap-y-4 border-t border-sand-200 pt-4.5 sm:grid-cols-2">
              <div>
                <dt class="text-[15px] font-bold">Impôt sur les loyers (IRF)</dt>
                <dd class="m-0 mt-0.5 text-[20px] font-extrabold">{{ formatFcfa(dossier.irf.remaining) }}</dd>
                <dd v-if="dossier.irf.paid" class="m-0 mt-0.5 text-[14px] text-ok-fg">{{ formatFcfaShort(dossier.irf.paid) }} déjà payés</dd>
              </div>
              <div>
                <dt class="text-[15px] font-bold">Taxe foncière (TFU)</dt>
                <dd class="m-0 mt-0.5 text-[20px] font-extrabold">{{ formatFcfa(dossier.tfu.remaining) }}</dd>
                <dd v-if="dossier.tfu.paid" class="m-0 mt-0.5 text-[14px] text-ok-fg">{{ formatFcfaShort(dossier.tfu.paid) }} déjà payés</dd>
                <dd v-if="dossier.tfu.unknown_items" class="m-0 mt-0.5 text-[14px] text-warn-fg">Sans {{ dossier.tfu.unknown_items === 1 ? 'un bien' : `${dossier.tfu.unknown_items} biens` }}, valeur à indiquer</dd>
              </div>
            </dl>
            <details class="group mt-4 border-t border-sand-200 pt-1.5">
              <summary class="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[15px] font-bold text-green-700 [&::-webkit-details-marker]:hidden">
                Comment c'est calculé <ChevronDown class="h-4 w-4 transition-transform group-open:rotate-180" :stroke-width="2.2" aria-hidden="true" />
              </summary>
              <div class="grid gap-x-8 gap-y-5 pb-2 pt-2 sm:grid-cols-2">
                <div>
                  <h3 class="mb-1 mt-0 text-[15px] font-bold">Impôt sur les loyers</h3>
                  <DataMoneyLine label="Loyers comptés" :value="formatFcfaShort(dossier.irf.base_total)" />
                  <DataMoneyLine :label="`Impôt, ${percent(dossier.irf.rate)}`" :value="formatFcfaShort(dossier.irf.gross - dossier.irf.fixed_fee)" />
                  <DataMoneyLine v-if="dossier.irf.fixed_fee" :label="dossier.irf.fixed_fee_label || 'Montant fixe'" :value="formatFcfaShort(dossier.irf.fixed_fee)" />
                  <DataMoneyLine v-if="dossier.irf.withheld_total" label="Déjà retenu" :value="`− ${formatFcfaShort(dossier.irf.withheld_total)}`" tone="credit" />
                  <DataMoneyLine v-if="dossier.irf.paid" label="Déjà payé" :value="`− ${formatFcfaShort(dossier.irf.paid)}`" tone="credit" />
                  <DataMoneyLine label="Reste" :value="formatFcfaShort(dossier.irf.remaining)" total />
                </div>
                <div>
                  <h3 class="mb-1 mt-0 text-[15px] font-bold">Taxe foncière</h3>
                  <DataMoneyLine v-for="i in included" :key="i.key" :label="i.tfu.notice_amount === null && i.tfu.rate !== null && i.tfu.amount !== null ? `${i.name}, ${percent(i.tfu.rate)}` : i.name" :value="i.tfu.amount === null ? 'à préciser' : formatFcfaShort(i.tfu.amount)" />
                  <DataMoneyLine v-if="dossier.tfu.paid_by_tenant" label="Payée par un locataire" :value="`− ${formatFcfaShort(dossier.tfu.paid_by_tenant)}`" tone="credit" />
                  <DataMoneyLine v-if="dossier.tfu.paid" label="Déjà payé" :value="`− ${formatFcfaShort(dossier.tfu.paid)}`" tone="credit" />
                  <DataMoneyLine label="Reste" :value="formatFcfaShort(dossier.tfu.remaining)" total />
                </div>
              </div>
              <p class="mb-1 mt-2 text-[14px] leading-[1.55] text-[var(--text-muted)]">
                Les séjours à la nuit ne sont pas comptés.
                <template v-if="dossier.exposure">Un paiement en retard peut être majoré de {{ percent(dossier.exposure.late_rate) }}, et de {{ percent(dossier.exposure.after_notice_rate) }} après une mise en demeure.</template>
                <template v-if="dossier.rule_set?.legal_source"> Source : {{ dossier.rule_set.legal_source }}.</template>
              </p>
            </details>
          </template>
          <p class="mb-0 mt-3 rounded-xl bg-sand-100 px-4 py-3 text-[14px] leading-[1.5] text-[var(--text-secondary)]">C'est une estimation, à vérifier auprès des impôts avant de payer. Ekaaro ne déclare et ne paie rien à votre place.</p>
        </section>

        <!-- Quand -->
        <section v-if="dossier.rule_set" :class="CARD">
          <h2 class="mb-1 mt-0 text-[17px] font-bold">Prochaines dates</h2>
          <ul v-if="deadlines.next.length" class="m-0 list-none p-0">
            <DataListRow v-for="d in deadlines.next" :key="d.code" :title="taxText(d.label.fr)" :subtitle="deadlineHelp(d.help.fr)">
              <template #lead><DataDateTile :date="d.due_date" /></template>
              <DataRowState :text="`Avant le ${fmtDay(d.due_date)}`" :detail="deadlineAmount(d) || undefined" />
              <template #action><CoreButton size="sm" tone="secondary" @click="marking = d; flash = ''">C'est fait</CoreButton></template>
              <template v-if="deadlineMenu(d).length" #menu><CoreActionMenu :label="`Actions pour ${taxText(d.label.fr)}`" :items="deadlineMenu(d)" @select="k => onDeadlineMenu(d, k)" /></template>
            </DataListRow>
          </ul>
          <p v-else class="mb-4 mt-2 text-[15px] text-[var(--text-muted)]">Aucune date à venir pour {{ year }}.</p>

          <details v-for="g in [{ key: 'past', label: 'Dates passées', list: deadlines.past }, { key: 'done', label: 'Déjà fait', list: deadlines.done }].filter(g => g.list.length)" :key="g.key" class="group border-t border-sand-200">
            <summary class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-bold [&::-webkit-details-marker]:hidden">
              <span>{{ g.label }} <span class="font-normal text-[var(--text-muted)]">({{ g.list.length }})</span></span>
              <ChevronDown class="h-4 w-4 text-[var(--text-faint)] transition-transform group-open:rotate-180" :stroke-width="2.2" aria-hidden="true" />
            </summary>
            <p v-if="g.key === 'past'" class="mb-1 mt-0 text-[14px] text-[var(--text-muted)]">Cochez ce que vous avez déjà fait.</p>
            <ul class="m-0 list-none p-0">
              <DataListRow v-for="d in g.list" :key="d.code" :title="taxText(d.label.fr)">
                <template #lead><DataDateTile :date="d.due_date" muted /></template>
                <DataRowState v-if="d.done_at" tone="ok" :text="`Fait le ${fmtDay(d.done_at)}`" />
                <DataRowState v-else-if="deadlineAmount(d)" :text="deadlineAmount(d)" />
                <template v-if="g.key === 'past'" #action><CoreButton size="sm" tone="secondary" @click="marking = d; flash = ''">C'est fait</CoreButton></template>
                <template v-if="deadlineMenu(d).length" #menu><CoreActionMenu :label="`Actions pour ${taxText(d.label.fr)}`" :items="deadlineMenu(d)" @select="k => onDeadlineMenu(d, k)" /></template>
              </DataListRow>
            </ul>
          </details>
        </section>

        <!-- Sur quoi -->
        <section :class="CARD">
          <h2 class="mb-1 mt-0 text-[17px] font-bold">Mes biens</h2>
          <ul class="m-0 list-none p-0">
            <DataListRow v-for="i in items" :key="i.key" :title="i.name" :subtitle="itemSubtitle(i)">
              <DataRowState v-if="!i.included" text="Pas compté" />
              <DataRowState v-else :tone="i.tfu.amount === null ? 'warn' : 'ok'" :text="i.tfu.amount === null ? 'Taxe foncière à préciser' : `Taxe foncière : ${tight(i.tfu.amount)}`" :detail="tfuOrigin(i)" />
              <template #action>
                <CoreButton v-if="i.included" size="sm" tone="secondary" @click="editingItem = i; flash = ''">Modifier</CoreButton>
                <CoreButton v-else size="sm" tone="secondary" @click="flash = ''; askInclude(i, true)">Compter</CoreButton>
              </template>
              <template v-if="i.included" #menu><CoreActionMenu :label="`Actions pour ${i.name}`" :items="[{ key: 'out', label: 'Ne plus compter', icon: X }]" @select="askInclude(i, false)" /></template>
            </DataListRow>
          </ul>
        </section>

        <template #side>
          <section v-if="suggestions.length" class="rounded-card bg-green-50 p-5 sm:px-5.5">
            <h2 class="m-0 text-[16px] font-bold text-green-900">Pour une estimation plus juste</h2>
            <ul class="m-0 mt-1 list-none p-0">
              <li v-for="s in suggestions" :key="s.key" class="flex items-center justify-between gap-4 border-b border-green-100 py-2.5 last:border-b-0 last:pb-0">
                <span class="min-w-0 text-[15px] leading-[1.45] text-green-900 [overflow-wrap:anywhere]">{{ s.text }}</span>
                <button type="button" class="min-h-11 flex-none text-[15px] font-bold text-green-700" @click="follow(s)">{{ s.action }}</button>
              </li>
            </ul>
          </section>

          <section :class="CARD">
            <h2 class="mb-1 mt-0 text-[16px] font-bold">Documents à remettre</h2>
            <ul class="m-0 list-none p-0">
              <li v-for="d in DOCUMENTS" :key="d.kind" class="border-b border-sand-200 last:border-b-0">
                <button type="button" class="flex min-h-16 w-full items-center gap-3 py-3 text-left disabled:opacity-60" :disabled="!!doc.loadingKey.value" @click="openDocument(d.kind)">
                  <span class="min-w-0 flex-1">
                    <span class="block text-[15px] font-bold">{{ d.title }}</span>
                    <span class="mt-0.5 block text-[14px] text-[var(--text-muted)]">{{ d.text }}</span>
                  </span>
                  <span class="flex-none text-[14px] font-bold text-green-700">{{ doc.loadingKey.value === d.kind ? 'Ouverture…' : 'Ouvrir' }}</span>
                </button>
              </li>
            </ul>
            <p v-if="docError" class="mb-4 mt-1 text-[14px] font-semibold text-danger-fg" role="alert">{{ docError }}</p>
          </section>

          <section :class="CARD">
            <div class="flex items-center justify-between gap-2">
              <h2 class="m-0 text-[16px] font-bold">Montants ajoutés</h2>
              <button type="button" :class="LINK" @click="entryForm = { entry: null, kinds: EXTRAS }; flash = ''"><Plus class="h-4 w-4" :stroke-width="2.2" aria-hidden="true" />Ajouter</button>
            </div>
            <ul v-if="entries.length" class="m-0 list-none p-0">
              <DataListRow v-for="e in entries" :key="e.id" :title="formatFcfa(e.amount)" :subtitle="[ENTRY_LABELS[e.kind], e.tenant_label, e.occurred_on ? fmtDay(e.occurred_on) : ''].filter(Boolean).join(' · ')">
                <template #menu><CoreActionMenu :label="`Actions pour ${ENTRY_LABELS[e.kind]}, ${formatFcfa(e.amount)}`" :items="[{ key: 'edit', label: 'Modifier', icon: Pencil }, { key: 'delete', label: 'Supprimer', icon: Trash2, danger: true }]" @select="k => onEntryMenu(e, k)" /></template>
              </DataListRow>
            </ul>
            <p v-else class="mb-4 mt-1 text-[15px] leading-[1.5] text-[var(--text-muted)]">Un loyer reçu en espèces, un impôt déjà payé : ajoutez ce qu'Ekaaro ne voit pas.</p>
          </section>

          <section v-if="profile" :class="CARD">
            <div class="flex items-center justify-between gap-2">
              <h2 class="m-0 text-[16px] font-bold">Réglages</h2>
              <button type="button" :class="LINK" @click="settingsOpen = true; flash = ''">Modifier</button>
            </div>
            <DataFacts class="mb-4 mt-1.5" :items="[
              { label: 'Vous louez en tant que', value: profile.taxpayer_type === 'business' ? 'Entreprise' : profile.taxpayer_type === 'individual' ? 'Particulier' : 'À préciser' },
              { label: 'Rappels', value: profile.enabled && profile.reminders_enabled ? `${profile.reminder_days_before} jour${profile.reminder_days_before > 1 ? 's' : ''} avant` : 'Aucun' }
            ]" />
            <button v-if="knownTenants.length" type="button" class="mb-3" :class="LINK" @click="tenantsOpen = true; flash = ''">Locataires qui retiennent l'impôt</button>
          </section>
        </template>
      </DataColumns>

      <ProTaxItemsModal v-if="choosing" :items="items" @close="closeAll" @saved="onSaved" />
      <ProTaxItemModal v-if="editingItem" :item="editingItem" :year="year" :entries="dossier.manual_entries" @close="closeAll" @saved="onSaved" />
      <ProTaxEntryModal v-if="entryForm" :year="year" :entry="entryForm.entry" :kinds="entryForm.kinds" :items="items" @close="closeAll" @saved="onSaved" />
      <ProTaxDeadlineModal v-if="marking" :deadline="marking" :year="year" @close="closeAll" @saved="onSaved" />
      <ProTaxTenantsModal v-if="tenantsOpen" :tenants="knownTenants" @close="closeAll" @saved="onSaved" />
      <ProTaxSettingsModal v-if="settingsOpen && profile" :profile="profile" @close="closeAll" @saved="onSaved" />
      <CoreConfirmModal v-if="request" :title="request.title" :text="request.text" :confirm="request.confirm" :keep="request.keep" :tone="request.tone" :busy="busy" :error="error" @close="close" @confirm="confirm" />
    </template>
  </div>
</template>
