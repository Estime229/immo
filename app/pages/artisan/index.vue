<script setup lang="ts">
import { useArtisanProfile } from '~/composables/useArtisanProfile'
import { missionTitle } from '~/utils/artisanRequests'
import { buildArtisanTodos, verificationTodo, type HomeTodo } from '~/utils/homeTodos'
import { REVIEW_DELAY } from '~/utils/kycStatus'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'artisan' })

/** Accueil de l'artisan : ce qui l'attend, les demandes de son métier, son solde. Même ordre que les deux autres accueils. */
const artisanApi = useArtisanRequestsApi()
const artisan = useArtisanProfile()
const wallet = useTenantWallet()
const { stage } = useVerification()
const { tradeLabel } = artisan

const mineBlock = useFetchBlock(() => artisanApi.listMine())
const openBlock = useFetchBlock(() => artisanApi.listOpen(artisan.tradeId.value ?? undefined).then(r => r.data))
const ready = ref(false)
onMounted(async () => {
  void wallet.ensureLoaded()
  void artisan.ensureTrades()
  await Promise.allSettled([artisan.ensureLoaded(), mineBlock.load()])
  ready.value = true
})
watch(artisan.tradeId, id => { if (id && import.meta.client) openBlock.load() }, { immediate: true })

const failed = computed(() => [mineBlock.state.value, artisan.state.value, openBlock.state.value, wallet.state.value].includes('error'))
function retry() {
  if (mineBlock.state.value === 'error') mineBlock.load()
  if (artisan.state.value === 'error') artisan.load()
  if (openBlock.state.value === 'error') openBlock.load()
  if (wallet.state.value === 'error') wallet.reload()
}

const todos = computed<HomeTodo[]>(() => {
  const kyc = verificationTodo(stage.value, 'artisan')
  // Sans métier, aucune demande ne lui parvient : c'est la première chose à régler.
  const trade: HomeTodo = { key: 'trade', label: 'Choisir mon métier', hint: 'Il décide des demandes que vous recevez.', cta: 'Choisir', to: '/artisan/profil' }
  return [
    ...(kyc?.late ? [kyc] : []),
    ...(artisan.missingTrade.value ? [trade] : []),
    ...buildArtisanTodos(mineBlock.items.value),
    ...(kyc && !kyc.late ? [kyc] : [])
  ]
})

/* ---- Demandes de son métier, sans celles où il a déjà candidaté ---- */
const REQUESTS_SHOWN = 3
const myPostingIds = computed(() => new Set(mineBlock.items.value.map(r => r.public_posting_id).filter(Boolean)))
const openRequests = computed(() => openBlock.items.value.filter(o => !myPostingIds.value.has(o.id)))

/** Part gardée par Ekaaro jusqu'à la fin des garanties : même calcul que la page Argent. */
const retained = computed(() => mineBlock.items.value
  .filter(r => r.paid_at && (r.status === 'in_progress' || r.status === 'completed'))
  .reduce((sum, r) => sum + (Number(r.retained_amount) || 0), 0))
</script>

<template>
  <div class="max-w-[880px] animate-[im-fade_.3s_ease_backwards]">
    <div v-if="!ready" class="flex flex-col gap-4.5" aria-busy="true">
      <DataSkeletonCard :height="150" :lines="1" />
      <DataSkeletonCard :height="150" :lines="1" />
    </div>

    <template v-else>
      <FeedbackPartialError v-if="failed" class="mb-5" @retry="retry" />
      <p v-if="stage === 'review'" class="mb-5 mt-0 text-[15px] text-[var(--text-muted)]">Vos documents sont en cours d'examen : réponse {{ REVIEW_DELAY }}.</p>

      <HomeTodoList :items="todos" :quiet="failed" />

      <section v-if="artisan.tradeId.value" class="mb-4.5">
        <h2 class="mb-3 mt-0 text-[18px] font-bold">Demandes pour votre métier</h2>
        <DataSkeletonCard v-if="['idle', 'loading'].includes(openBlock.state.value)" :height="110" :lines="1" />
        <div v-else class="divide-y divide-sand-200 rounded-card bg-white px-5 shadow-soft">
          <div v-for="r in openRequests.slice(0, REQUESTS_SHOWN)" :key="r.id" class="flex items-center gap-3 py-3.5">
            <div class="min-w-0 flex-1">
              <p class="m-0 text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{{ missionTitle(r.description, tradeLabel(r.trade_reference_id)).text }}</p>
              <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ r.unit?.name ?? 'Logement' }} · publiée le {{ frDate(r.created_at, { day: 'numeric', month: 'short' }) }}</p>
            </div>
            <NuxtLink :to="`/artisan/missions?tab=ouvertes&request=${r.id}`" class="inline-flex min-h-11 flex-none items-center text-[15px] font-bold text-green-700">Voir</NuxtLink>
          </div>
          <p v-if="!openRequests.length" class="m-0 py-4 text-[15px] text-[var(--text-muted)]">{{ openBlock.state.value === 'error' ? 'Pas disponible pour le moment.' : 'Aucune nouvelle demande pour l\'instant. Elles s\'afficheront ici.' }}</p>
          <NuxtLink v-if="openRequests.length > REQUESTS_SHOWN" to="/artisan/missions?tab=ouvertes" class="flex min-h-12 items-center text-[15px] font-bold text-green-700">Voir les {{ openRequests.length }} demandes</NuxtLink>
        </div>
      </section>

      <div class="flex min-h-16 items-center gap-3 rounded-card bg-white px-5 py-3 shadow-soft">
        <div class="min-w-0 flex-1">
          <!-- Un solde inconnu ne s'affiche jamais « 0 F ». -->
          <p class="m-0 text-[15px]">Solde : <strong>{{ wallet.state.value === 'success' ? formatFcfaShort(wallet.balanceTotal.value) : wallet.state.value === 'error' ? 'indisponible' : '…' }}</strong></p>
          <p v-if="retained > 0" class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ formatFcfaShort(retained) }} gardés jusqu'à la fin de la garantie</p>
        </div>
        <NuxtLink to="/artisan/facturation" class="inline-flex min-h-11 flex-none items-center text-[15px] font-bold text-green-700">Voir l'argent</NuxtLink>
      </div>
    </template>
  </div>
</template>
