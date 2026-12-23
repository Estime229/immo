<script setup lang="ts">
import { Megaphone, Plus } from '@lucide/vue'
import { frDate } from '~/utils/dates'
import { requestBudgetLabel, requestState, requestTitle } from '~/utils/housingRequest'

definePageMeta({ layout: 'locataire' })

const route = useRoute()
const router = useRouter()
const housingRequestsApi = useHousingRequestsApi()
const block = useFetchBlock(() => housingRequestsApi.fetchMine())
const showCreate = ref(false)
const flash = ref('')
onMounted(() => {
  // Anciens liens (notifications et emails déjà envoyés).
  const old = route.query.request
  if (typeof old === 'string' && old) {
    navigateTo(`/locataire/demandes/${old}`, { replace: true })
    return
  }
  // `?nouvelle=1` (recherche sans résultat) ouvre directement le formulaire, une seule fois.
  if (route.query.nouvelle === '1') {
    showCreate.value = true
    const { nouvelle: _, ...query } = route.query
    router.replace({ query })
  }
  block.load()
})
function onCreated() {
  showCreate.value = false
  flash.value = 'Demande publiée : les propriétaires peuvent maintenant vous proposer un logement.'
  block.load()
}
/** Les demandes ouvertes d'abord, puis de la plus récente à la plus ancienne. */
const rows = computed(() => [...block.items.value]
  .sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.created_at.localeCompare(a.created_at))
  .map(r => ({
    id: r.id,
    open: r.status === 'open',
    title: requestTitle(r, 'Votre demande'),
    subtitle: r.description,
    state: requestState(r),
    detail: requestBudgetLabel(r) ?? `Publiée le ${frDate(r.created_at, { day: 'numeric', month: 'short' })}`
  })))
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="block.state.value === 'success'" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 min-w-0 flex-1 basis-[280px] text-[15px] text-[var(--text-muted)]">Dites ce que vous cherchez : les propriétaires vous proposent un logement.</p>
      <CoreButton class="inline-flex items-center gap-1.5" @click="showCreate = true"><Plus class="h-4 w-4" :stroke-width="2.2" aria-hidden="true" />Publier une demande</CoreButton>
    </div>
    <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>

    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 2" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="block.state.value === 'error'" tone="danger">
      Impossible de charger vos demandes pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="block.load">Réessayer</button>
    </FeedbackAlertBanner>
    <FeedbackEmptyState
      v-else-if="block.state.value === 'empty'"
      :icon="Megaphone"
      title="Aucune demande de logement"
      description="Dites ce que vous cherchez (ville, budget, séjour ou location) : les propriétaires vous proposent un logement."
      action-label="Publier une demande"
      @action="showCreate = true"
    />
    <ul v-else class="m-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5">
      <DataListRow v-for="r in rows" :key="r.id" :to="`/locataire/demandes/${r.id}`" :title="r.title" :subtitle="r.subtitle">
        <template #lead><DataIconTile :icon="Megaphone" :muted="!r.open" /></template>
        <DataRowState :text="r.state.text" :tone="r.state.tone" :detail="r.detail" />
      </DataListRow>
    </ul>
    <TenantHousingRequestModal v-if="showCreate" @close="showCreate = false" @created="onCreated" />
  </div>
</template>
