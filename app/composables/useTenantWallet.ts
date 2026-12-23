import type { WalletSummary } from '~/types/wallet'
import type { FetchState } from '~/utils/fetchState'
import { deriveFetchState } from '~/utils/fetchState'
import { spendableBalance, walletAmount } from '~/utils/wallet'

/**
 * Solde du wallet, partagé entre le tableau de bord, `/locataire/wallet` et
 * la modale de paiement — un seul appel à /wallet/me tant que `reload()`
 * n'est pas demandé, même verrou anti-double-fetch que useTenantLeases().
 *
 * Un seul solde, `balance_total` : l'ancienne tirelire (`balance_savings`) n'est plus lue.
 *
 * Le verrou anti-double-fetch (`inFlight`) est porté par `useNuxtApp()`, pas
 * par un `let` de module — même raison que `sharedRefreshLock` dans
 * `useApiAuth.ts` (Lot 36) : un `let` de module survit entre les requêtes SSR
 * de différents visiteurs, donc la promesse en vol d'un premier utilisateur
 * serait réutilisée (et jamais réappliquée) pour un second dont `wallet`
 * resterait alors indéfiniment vide/en chargement.
 */
export function useTenantWallet() {
  const walletApi = useWalletApi()
  const wallet = useState<WalletSummary | null>('tenantWallet', () => null)
  const state = useState<FetchState>('tenantWalletState', () => 'idle')
  const nuxtApp = useNuxtApp() as unknown as { _tenantWalletInFlight?: Promise<void> | null }

  const balanceTotal = computed(() => walletAmount(wallet.value?.balance_total))
  /** Ce qu'un paiement ou un retrait peut prélever : le solde, ou 0 s'il est négatif. */
  const spendable = computed(() => spendableBalance(balanceTotal.value))

  async function reload() {
    state.value = 'loading'
    try {
      wallet.value = await walletApi.fetchMe()
      const derived = deriveFetchState({ loading: false, errored: false, itemCount: 1 })
      state.value = derived === 'empty-filtered' ? 'empty' : derived
    } catch {
      state.value = 'error'
    }
  }

  function ensureLoaded() {
    if (state.value === 'success' || state.value === 'loading') return nuxtApp._tenantWalletInFlight ?? Promise.resolve()
    if (!nuxtApp._tenantWalletInFlight) {
      nuxtApp._tenantWalletInFlight = reload().finally(() => { nuxtApp._tenantWalletInFlight = null })
    }
    return nuxtApp._tenantWalletInFlight
  }

  return { wallet, state, balanceTotal, spendable, ensureLoaded, reload }
}
