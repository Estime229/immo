import type { RecoveryList } from '~/types/recovery'

/** L'API prépare les PDF une fois par minute : une relecture toutes les 10 s suffit. */
const REFRESH_MS = 10_000

/** Les dossiers de recouvrement d'un bail, relus tant que l'un d'eux est en préparation. */
export function useLeaseRecovery(leaseId: () => string | null | undefined, enabled: () => boolean) {
  const recoveryApi = useRecoveryApi()
  const list = ref<RecoveryList | null>(null)
  const failed = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let left = false
  let loadedFor: string | null = null

  async function load() {
    clearTimeout(timer)
    const id = enabled() ? (leaseId() ?? null) : null
    if (id !== loadedFor) {
      list.value = null
      failed.value = false
      loadedFor = id
    }
    if (!id) return
    try {
      const found = await recoveryApi.list(id)
      // Réponse d'un bail qu'on a quitté entre-temps : ignorée.
      if (loadedFor !== id) return
      list.value = found
      failed.value = false
    } catch {
      if (loadedFor !== id) return
      if (!list.value) failed.value = true
    }
    clearTimeout(timer)
    if (!left && list.value?.dossiers.some(d => d.status === 'pending')) timer = setTimeout(load, REFRESH_MS)
  }
  watch([leaseId, enabled], load, { immediate: import.meta.client })
  onBeforeUnmount(() => {
    left = true
    clearTimeout(timer)
  })

  return { list, failed, load }
}
