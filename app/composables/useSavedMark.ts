/** « Enregistré » à côté d'une valeur, quelques secondes après la fermeture de sa fenêtre. */
export function useSavedMark(ms = 3500) {
  const saved = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  function mark() {
    saved.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { saved.value = false }, ms)
  }
  onBeforeUnmount(() => clearTimeout(timer))
  return { saved, mark }
}
