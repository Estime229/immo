/**
 * Profils en lignes (audit Airbnb F8) : une ligne par information, avec sa valeur,
 * la raison de la demande et un bouton « Modifier » ou « Ajouter ». Logique pure, testée dans
 * tests/accountSettings.test.ts.
 */
import type { VerificationStage } from '~/utils/kycStatus'

export const NOT_SET = 'Non renseigné'

/** « Modifier » si la ligne a déjà une valeur, « Ajouter » sinon. */
export function rowAction(hasValue: boolean): 'Modifier' | 'Ajouter' {
  return hasValue ? 'Modifier' : 'Ajouter'
}

/**
 * Champ chiffré côté serveur (nom légal, profession, contact d'urgence) : `GET /profile/me` ne
 * renvoie qu'un masque, jamais la valeur. On dit seulement s'il est renseigné.
 */
export function secretValue(masked: string | null | undefined): string {
  return masked ? 'Renseigné' : NOT_SET
}

function amount(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`
}

/** Budget mensuel en une phrase : « De 40 000 F à 90 000 F par mois », « Jusqu'à 90 000 F par mois »… */
export function budgetValue(min: string | null | undefined, max: string | null | undefined): string {
  const lo = Number(min) || 0
  const hi = Number(max) || 0
  if (lo && hi) return `De ${amount(lo)} à ${amount(hi)} par mois`
  if (hi) return `Jusqu'à ${amount(hi)} par mois`
  if (lo) return `À partir de ${amount(lo)} par mois`
  return NOT_SET
}

/** Zones préférées : les trois premières, puis « et 2 autres ». */
export function zonesValue(zones: readonly string[] | null | undefined, max = 3): string {
  const list = (zones ?? []).map(z => z.trim()).filter(Boolean)
  if (!list.length) return NOT_SET
  const shown = list.slice(0, max).join(', ')
  const rest = list.length - max
  return rest > 0 ? `${shown} et ${rest} autre${rest > 1 ? 's' : ''}` : shown
}

/** Bouton de la ligne « Vérification d'identité », selon l'étape du dossier. */
export const VERIFICATION_ACTION: Record<VerificationStage, string> = {
  verified: 'Voir',
  review: 'Voir',
  rejected: 'Recommencer',
  todo: 'Vérifier'
}

export type SecretKey = 'full_name' | 'profession' | 'emergency_contact' | 'company' | 'ifu' | 'rccm'

/**
 * Ce qu'il faut envoyer pour un champ chiffré. `clear` : la valeur enregistrée est effacée
 * (l'API enregistre une chaîne vide comme absente). Rien de tapé et rien à effacer : `null`,
 * il n'y a rien à envoyer.
 */
export function secretPayload(key: SecretKey, value: string, clear: boolean): Partial<Record<SecretKey, string>> | null {
  if (clear) return { [key]: '' }
  const v = value.trim()
  return v ? { [key]: v } : null
}

/**
 * Budget à envoyer. Un budget vidé alors qu'il était enregistré est effacé (chaîne vide) plutôt
 * qu'ignoré. `null` quand rien ne change.
 */
export function budgetPayload(
  min: string,
  max: string,
  saved: { budget_min: string | null; budget_max: string | null }
): { error: string } | { payload: { budget_min?: string; budget_max?: string } | null } {
  if (min && max && Number(min) > Number(max)) return { error: 'Le budget minimum dépasse le budget maximum.' }
  const payload: { budget_min?: string; budget_max?: string } = {}
  if (min !== (saved.budget_min ?? '') && (min || saved.budget_min)) payload.budget_min = min
  if (max !== (saved.budget_max ?? '') && (max || saved.budget_max)) payload.budget_max = max
  return { payload: Object.keys(payload).length ? payload : null }
}

/** Ajoute une zone sans doublon (casse ignorée) ; une saisie vide ne change rien. */
export function addZone(zones: readonly string[], input: string): string[] {
  const z = input.trim()
  if (!z || zones.some(x => x.toLowerCase() === z.toLowerCase())) return [...zones]
  return [...zones, z]
}

export type ProfileSection = 'infos' | 'verification' | 'securite' | 'notifications'

/**
 * Les anciens onglets du profil (`?tab=securite`, `?tab=notifs`) deviennent des sections d'une
 * même page : un lien déjà envoyé mène à la bonne section.
 */
export function sectionFromTab(tab: unknown): ProfileSection | null {
  if (tab === 'securite') return 'securite'
  if (tab === 'notifs' || tab === 'notifications') return 'notifications'
  if (tab === 'verification') return 'verification'
  if (tab === 'infos') return 'infos'
  return null
}
