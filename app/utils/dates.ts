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

/** « 10 h », « 10 h 30 » : l'heure comme on la dit. */
export function frTime(iso: string): string {
  const d = new Date(iso)
  const m = d.getMinutes()
  return `${d.getHours()} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`
}

/** « samedi 26 décembre à 10 h » ; `short` : « sam. 26 déc. à 10 h ». */
export function frDayTime(iso: string, short = false): string {
  const w = short ? 'short' : 'long'
  return `${frDate(iso, { weekday: w, day: 'numeric', month: w })} à ${frTime(iso)}`
}
