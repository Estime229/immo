/**
 * Ouverture de la fenêtre « Mettre un bien en location » (components/layout/BecomeLandlordModal.vue),
 * montée une seule fois dans app.vue comme la fenêtre de vérification : l'interrupteur des espaces,
 * la page /louer et le menu de l'île l'ouvrent sans la recopier.
 */
export function useBecomeLandlord() {
  const isOpen = useState<boolean>('becomeLandlordOpen', () => false)
  return {
    isOpen,
    open: () => { isOpen.value = true },
    close: () => { isOpen.value = false }
  }
}
