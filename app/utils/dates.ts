/**
 * Date en français, comme `toLocaleDateString('fr-FR', options)`, avec « 1er » pour le premier
 * jour du mois quand le mois est écrit en lettres : « 1er déc. », « lundi 1er décembre ».
 * Une date tout en chiffres (« 01/12/2026 ») reste telle quelle. Date invalide : chaîne vide
 * (au lieu de « Invalid Date » affiché à l'écran).
 */
export function frDate(value: string | number | Date, options: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const textMonth = options.month === 'long' || options.month === 'short' || options.month === 'narrow'
  return new Intl.DateTimeFormat('fr-FR', options)
    .formatToParts(date)
    .map(p => (textMonth && p.type === 'day' && Number(p.value) === 1 ? '1er' : p.value))
    .join('')
}
