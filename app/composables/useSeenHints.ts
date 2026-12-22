/**
 * Conseils de page déjà lus (bouton « Compris » de `<LayoutGuideHint id="…">`). Un état partagé
 * entre composants (useState) recopié dans un cookie : le serveur le lit au rendu, sans flash avant
 * hydratation, et deux conseils fermés sur la même page ne s'écrasent pas l'un l'autre.
 */
export function useSeenHints() {
  const cookie = useCookie<string[] | null>('ekaaro_hints_seen', {
    default: () => null,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365
  })
  const seen = useState<string[]>('hintsSeen', () => (Array.isArray(cookie.value) ? cookie.value.filter(k => typeof k === 'string') : []))

  function save(next: string[]) {
    seen.value = next
    cookie.value = next.length ? next : null
  }
  const isSeen = (key: string) => seen.value.includes(key)
  function markSeen(key: string) {
    if (!isSeen(key)) save([...seen.value, key])
  }

  return { isSeen, markSeen }
}
