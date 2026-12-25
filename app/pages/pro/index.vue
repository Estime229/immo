<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { LandlordStats } from '~/types/landlord'
import { buildOwnerTodos, verificationTodo, type HomeTodo } from '~/utils/homeTodos'
import { ownerDepositTodos } from '~/utils/deposit'
import { REVIEW_DELAY } from '~/utils/kycStatus'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

/**
 * Accueil du propriétaire : ce qui attend une réponse, les loyers du mois, les biens. Même ordre que
 * les accueils locataire et artisan. Le graphique des revenus est dans « Argent » ; ne pas remettre
 * ici de tuiles de chiffres.
 */
const statsApi = useLandlordStatsApi()
const rentalApi = useRentalRequestsApi()
const visitsApi = useVisitsApi()
const signalsApi = useSignalsApi()
const depositsApi = useDepositsApi()
const { stage } = useVerification()

const stats = ref<LandlordStats | null>(null)
const state = ref<'loading' | 'success' | 'error'>('loading')
const requestsBlock = useFetchBlock(() => rentalApi.fetchMine('landlord'))
const visitsBlock = useFetchBlock(() => visitsApi.fetchMine('landlord'))
const signalsBlock = useFetchBlock(() => signalsApi.list({ status: 'open', as: 'landlord' }))
const depositsBlock = useFetchBlock(() => depositsApi.fetchMine())
const blocks = [requestsBlock, visitsBlock, signalsBlock, depositsBlock]

async function loadStats() {
  try {
    stats.value = await statsApi.fetchStats()
    state.value = 'success'
  } catch {
    state.value = 'error'
  }
}
/** Attendre toutes les listes : sinon « tout est à jour » s'affiche avant l'arrivée des candidatures. */
const ready = ref(false)
onMounted(async () => {
  await Promise.allSettled([loadStats(), ...blocks.map(b => b.load())])
  ready.value = true
})

const failed = computed(() => state.value === 'error' || blocks.some(b => b.state.value === 'error'))
function retry() {
  if (state.value === 'error') void loadStats()
  blocks.filter(b => b.state.value === 'error').forEach(b => b.load())
}

const isNewAccount = computed(() => stats.value?.totalProperties === 0)
const todos = computed<HomeTodo[]>(() => {
  const kyc = verificationTodo(stage.value, 'pro')
  const publish: HomeTodo = { key: 'publish', label: 'Publier mon premier bien', hint: 'Le type, la ville, le prix et 5 photos.', cta: 'Publier', to: '/pro/biens/ajouter' }
  return [
    ...(kyc ? [kyc] : []),
    ...(isNewAccount.value ? [publish] : []),
    ...buildOwnerTodos({ alerts: stats.value?.alerts ?? [], requests: requestsBlock.items.value, visits: visitsBlock.items.value, signals: signalsBlock.items.value, deposits: ownerDepositTodos(depositsBlock.items.value) })
  ]
})

const month = frDate(new Date(), { month: 'long' })
const PROPERTIES_SHOWN = 5
const properties = computed(() => (stats.value?.properties ?? []).slice(0, PROPERTIES_SHOWN))
function occupancy(p: { occupiedUnits: number; totalUnits: number }) {
  if (!p.totalUnits) return 'Aucun logement ajouté'
  return `${p.occupiedUnits} logement${p.occupiedUnits > 1 ? 's' : ''} loué${p.occupiedUnits > 1 ? 's' : ''} sur ${p.totalUnits}`
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="!ready" class="flex flex-col gap-4.5" aria-busy="true">
      <DataSkeletonCard :height="150" :lines="1" />
      <DataSkeletonCard :height="96" :lines="1" />
    </div>

    <template v-else>
      <FeedbackPartialError v-if="failed" class="mb-5" @retry="retry" />
      <p v-if="stage === 'review'" class="mb-5 mt-0 text-[15px] text-[var(--text-muted)]">Votre pièce d'identité est en cours d'examen : réponse {{ REVIEW_DELAY }}. En attendant, préparez vos biens : vos annonces seront visibles dès la validation.</p>

      <HomeTodoList :items="todos" :quiet="failed" />

      <template v-if="stats && !isNewAccount">
        <section class="mb-7">
          <h2 class="mb-3 mt-0 text-[18px] font-bold">Mes loyers</h2>
          <div class="flex flex-wrap items-center gap-x-10 gap-y-3 rounded-card bg-white p-5 shadow-soft">
            <div>
              <p class="m-0 text-[14px] text-[var(--text-muted)]">Encaissés en {{ month }}</p>
              <p class="mb-0 mt-0.5 text-[22px] font-bold">{{ formatFcfaShort(stats.revenueThisMonth) }}</p>
            </div>
            <div>
              <p class="m-0 text-[14px] text-[var(--text-muted)]">En retard</p>
              <p class="mb-0 mt-0.5 text-[22px] font-bold" :class="stats.overdueAmount > 0 ? 'text-danger-fg' : ''">{{ stats.overdueAmount > 0 ? formatFcfaShort(stats.overdueAmount) : 'Aucun' }}</p>
            </div>
            <NuxtLink to="/pro/wallet" class="inline-flex min-h-11 items-center text-[15px] font-bold text-green-700 sm:ml-auto">Voir l'argent</NuxtLink>
          </div>
        </section>

        <section v-if="properties.length">
          <h2 class="mb-3 mt-0 text-[18px] font-bold">Mes biens</h2>
          <div class="divide-y divide-sand-200 rounded-card bg-white px-5 shadow-soft">
            <NuxtLink v-for="p in properties" :key="p.id" :to="`/pro/biens/fiche?id=${p.id}`" class="flex min-h-16 items-center gap-3 py-3 text-inherit no-underline">
              <span class="min-w-0 flex-1">
                <span class="block text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{{ p.title }}</span>
                <span class="mt-0.5 block text-[14px] text-[var(--text-muted)]">{{ occupancy(p) }}</span>
              </span>
              <ChevronRight class="h-[18px] w-[18px] flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink v-if="stats.totalProperties > properties.length" to="/pro/biens" class="flex min-h-12 items-center text-[15px] font-bold text-green-700">Voir les {{ stats.totalProperties }} biens</NuxtLink>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
