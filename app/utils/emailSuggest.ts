/**
 * Correction des fautes de frappe dans le domaine d'une adresse email (« gmial.com »,
 * « yaho.fr », « gmail.con »). Le code de connexion part par email : une faute envoie le code
 * vers une adresse qui n'existe pas, et l'utilisateur attend pour rien (revue du parcours,
 * 21/12/2026). On propose la correction avant l'envoi, sans jamais l'imposer.
 */

/** Domaines les plus courants au Bénin, dans l'ordre de préférence en cas d'égalité. */
export const COMMON_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.fr',
  'yahoo.com',
  'hotmail.com',
  'hotmail.fr',
  'outlook.com',
  'outlook.fr',
  'live.fr',
  'icloud.com'
] as const

/**
 * Distance d'édition où l'inversion de deux lettres voisines compte pour une seule faute
 * (« gmial » → « gmail ») : c'est la faute de frappe la plus fréquente.
 */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1)
    }
  }
  return d[a.length]![b.length]!
}

/**
 * Adresse corrigée à proposer, ou `null` si le domaine est déjà un domaine courant, s'il en est
 * trop éloigné (une adresse d'entreprise n'est jamais « corrigée »), ou si l'adresse n'a pas de
 * domaine. Deux fautes tolérées sur un domaine long, une seule sur un domaine court.
 */
export function suggestEmail(email: string): string | null {
  const value = email.trim().toLowerCase()
  const at = value.lastIndexOf('@')
  if (at <= 0 || at === value.length - 1) return null
  const local = value.slice(0, at)
  const domain = value.slice(at + 1)
  if ((COMMON_EMAIL_DOMAINS as readonly string[]).includes(domain)) return null
  let best: { domain: string; distance: number } | null = null
  for (const candidate of COMMON_EMAIL_DOMAINS) {
    const distance = editDistance(domain, candidate)
    const tolerance = candidate.length >= 9 ? 2 : 1
    if (distance <= tolerance && (!best || distance < best.distance)) best = { domain: candidate, distance }
  }
  return best ? `${local}@${best.domain}` : null
}
