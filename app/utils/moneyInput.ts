/**
 * Saisie d'un montant en FCFA : chiffres seuls, groupés par trois (« 150 000 ») pendant la frappe,
 * comme ils sont écrits partout ailleurs (formatFcfa). Le modèle reste une chaîne de chiffres sans
 * espace, celle qu'attendaient déjà les formulaires (`Number(model)`).
 */

/** Ce que la personne a tapé → chiffres seuls, sans zéro inutile en tête (« 0 » reste « 0 »). */
export function moneyDigits(typed: string): string {
  return typed.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
}

/**
 * Valeur du modèle → texte affiché. Accepte aussi un montant venu de l'API (« 50000.00 ») :
 * la partie décimale n'est pas lue comme des chiffres en plus.
 */
export function formatMoneyInput(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const raw = String(value).trim()
  const digits = /^\d+(\.\d+)?$/.test(raw) ? String(Math.round(Number(raw))) : moneyDigits(raw)
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** Position du curseur dans le texte groupé, après le n-ième chiffre (les espaces ajoutés ne le font pas sauter). */
export function caretAfterDigits(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]!)) seen++
    if (seen === digitCount) return i + 1
  }
  return formatted.length
}

/**
 * Pour un `<input>` de montant écrit à la main (grands champs des paiements) : réécrit le texte
 * groupé, garde le curseur à sa place et renvoie les chiffres à ranger dans le modèle.
 */
export function applyMoneyInput(e: Event): string {
  const el = e.target as HTMLInputElement
  const caret = el.selectionStart ?? el.value.length
  const digitsBeforeCaret = moneyDigits(el.value.slice(0, caret)).length
  const digits = moneyDigits(el.value)
  const formatted = formatMoneyInput(digits)
  el.value = formatted
  const pos = caretAfterDigits(formatted, digitsBeforeCaret)
  el.setSelectionRange(pos, pos)
  return digits
}
