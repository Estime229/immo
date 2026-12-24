import { describe, expect, it } from 'vitest'
import { listingState, monthlyRevenue, sortMedia, unitPriceLabel, unitsSummary } from '../app/utils/proProperties'

const u = (unit_status: string, over: object = {}) => ({ unit_status, price: '90000.00', ...over })
const clean = (s: string) => s.replace(/\s/g, ' ')

describe('listingState — propriétaire pas encore vérifié', () => {
  it('prêt mais pas encore visible ; sans logement ou tout occupé, rien ne change', () => {
    expect(listingState([{ unit_status: 'available' }], false)).toBe('pending')
    expect(listingState([{ unit_status: 'available' }])).toBe('online')
    expect(listingState([], false)).toBe('incomplete')
    expect(listingState([{ unit_status: 'occupied' }], false)).toBe('full')
  })
})

describe('unitsSummary', () => {
  it('résume les logements en une ligne', () => {
    expect(unitsSummary([])).toBe('Aucun logement')
    expect(unitsSummary([u('occupied')])).toBe('1 logement, occupé')
    expect(unitsSummary([u('available'), u('available')])).toBe('2 logements, tous libres')
    expect(unitsSummary([u('occupied'), u('available'), u('occupied')])).toBe('3 logements : 2 occupés, 1 libre')
  })
  it('ne dit pas « libre » d\'un logement en préavis ou en maintenance', () => {
    expect(unitsSummary([u('notice_given')])).toBe('1 logement, en préavis')
    expect(unitsSummary([u('occupied'), u('maintenance')])).toBe('2 logements : 1 occupé, 1 en maintenance')
  })
  it('garde le total si un statut est inconnu', () => {
    expect(unitsSummary([u('autre')])).toBe('1 logement')
    expect(unitsSummary([u('autre'), u('occupied')])).toBe('2 logements : 1 occupé')
  })
})

describe('prix', () => {
  it('additionne les loyers des logements occupés, sans les prix à la nuit', () => {
    expect(monthlyRevenue([u('occupied'), u('available'), u('occupied', { nightly_price: 15000 }), u('occupied', { monthly_price: 60000, nightly_price: 9000 })])).toBe(150000)
  })
  it('écrit l\'unité seulement quand elle est connue', () => {
    expect(clean(unitPriceLabel(u('available', { monthly_price: 90000 })))).toBe('90 000 F / mois')
    expect(clean(unitPriceLabel(u('available', { monthly_price: 90000, nightly_price: 15000 })))).toBe('90 000 F / mois · 15 000 F / nuit')
    expect(clean(unitPriceLabel(u('available')))).toBe('90 000 F')
  })
  it('met la photo principale en premier', () => {
    expect(sortMedia([{ id: 1, rank: 1 }, { id: 2, rank: 3, is_primary: true }, { id: 3, rank: 0 }]).map(m => m.id)).toEqual([2, 3, 1])
  })
})
