import { describe, expect, it } from 'vitest'
import { frDate } from '~/utils/dates'

describe('frDate', () => {
  it('écrit «\u00a01er\u00a0» pour le premier jour quand le mois est en lettres', () => {
    expect(frDate('2026-12-01T12:00:00', { day: 'numeric', month: 'short' })).toBe('1er déc.')
    expect(frDate('2026-12-01T12:00:00', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('1er décembre 2026')
    expect(frDate('2026-12-01T12:00:00', { weekday: 'long', day: 'numeric', month: 'long' })).toBe('mardi 1er décembre')
  })

  it('ne touche pas aux autres jours ni aux dates en chiffres', () => {
    expect(frDate('2026-12-11T12:00:00', { day: 'numeric', month: 'short' })).toBe('11 déc.')
    expect(frDate('2026-12-21T12:00:00', { day: 'numeric', month: 'long' })).toBe('21 décembre')
    expect(frDate('2026-12-01T12:00:00', { day: '2-digit', month: '2-digit', year: 'numeric' })).toBe('01/12/2026')
    expect(frDate('2026-12-01T12:00:00', { month: 'long', year: 'numeric' })).toBe('décembre 2026')
  })

  it('donne le même texte que toLocaleDateString hors premier du mois', () => {
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    const d = new Date('2026-03-15T09:05:00')
    expect(frDate(d, opts)).toBe(d.toLocaleString('fr-FR', opts))
  })

  it('renvoie une chaîne vide pour une date invalide', () => {
    expect(frDate('pas une date', { day: 'numeric', month: 'short' })).toBe('')
  })
})
