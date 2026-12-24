import type { Deposit } from '~/types/deposit'

/** La restitution de la caution d'un bail terminé, relue quand le bail change. */
export function useLeaseDeposit(leaseId: () => string | null | undefined, ended: () => boolean) {
  const depositsApi = useDepositsApi()
  const deposit = ref<Deposit | null>(null)
  const state = ref<'idle' | 'loading' | 'error' | 'ready'>('idle')

  async function load() {
    const id = ended() ? leaseId() : null
    if (!id) {
      deposit.value = null
      state.value = 'idle'
      return
    }
    // Relecture du même bail : on garde ce qui est à l'écran.
    if (deposit.value?.lease_id !== id) {
      deposit.value = null
      state.value = 'loading'
    }
    try {
      const found = await depositsApi.fetchByLease(id)
      // Réponse d'un bail qu'on a quitté entre-temps : ignorée.
      if (leaseId() !== id) return
      deposit.value = found
      state.value = 'ready'
    } catch {
      if (leaseId() === id && !deposit.value) state.value = 'error'
    }
  }
  watch([leaseId, ended], load, { immediate: import.meta.client })

  return { deposit, state, load }
}
