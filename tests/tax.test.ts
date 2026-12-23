import { describe, expect, it } from 'vitest'
import type { TaxDeadline, TaxDossier, TaxItem } from '../app/types/tax'
import { deadlineHelp, documentOf, groupDeadlines, hasStarted, parseAmount, parseRate, paymentKindOf, taxRemaining, taxSuggestions, taxText, taxYearFromQuery, taxYears, tfuOrigin } from '../app/utils/tax'

const item = (key: string, o: Partial<TaxItem> = {}): TaxItem => ({
  key, kind: 'property', id: key, name: `Bien ${key}`, city_id: 'c', city_name: 'Cotonou', setting_id: null, included: true, land_type: 'built',
  rental_value: null, tfu_rate_override: null, units_count: 1, occupied_units_count: 1, collected_rent: 0, manual_rent: 0,
  tfu: { base: null, base_origin: 'unknown', rate: 6, estimate: null, notice_amount: null, amount: null }, ...o
})
const missing = (code: string, target: string | null = null) => ({ code, message: { fr: '' }, target })
const deadline = (code: string, status: TaxDeadline['status'], tax: 'irf' | 'tfu' = 'irf'): TaxDeadline => ({ code, tax, status, label: { fr: code }, help: { fr: '' }, due_date: '2026-03-10', done_at: null })

describe('années', () => {
  it('commence à la première année du barème, la plus récente d\'abord', () => {
    expect(taxYears(2026)).toEqual([2026])
    expect(taxYears(2028)).toEqual([2028, 2027, 2026])
    expect(taxYears(2025)).toEqual([2026])
  })
  it('ignore une année inconnue dans l\'adresse', () => {
    expect(taxYearFromQuery('2026', 2027)).toBe(2026)
    expect(taxYearFromQuery('2019', 2027)).toBe(2027)
    expect(taxYearFromQuery('abc', 2027)).toBe(2027)
    expect(taxYearFromQuery(undefined, 2027)).toBe(2027)
  })
})

describe('taxText', () => {
  it('traduit les sigles et le nom de l\'ancienne marque', () => {
    expect(taxText('TFU — acompte de 50 %')).toBe('Taxe foncière\u00a0: acompte de 50 %')
    expect(taxText('IRF — 1er acompte')).toBe('Impôt sur les loyers\u00a0: 1er acompte')
    expect(taxText('Immo prépare ce document.')).toBe('Ekaaro prépare ce document.')
    expect(taxText('Immobilier')).toBe('Immobilier')
  })
  it('garde une phrase d\'aide, sans répéter la date', () => {
    expect(deadlineHelp("Avant le 30 avril : le reste de la taxe. Immo la calcule.")).toBe('Le reste de la taxe.')
    expect(deadlineHelp("Deuxième quart de l'impôt.")).toBe("Deuxième quart de l'impôt.")
  })
})

describe('reste à payer', () => {
  const irf = { remaining: 100 } as TaxDossier['irf'], tfu = { remaining: 50 } as TaxDossier['tfu']
  it('additionne les deux impôts, et reste inconnu sans barème', () => {
    expect(taxRemaining({ irf, tfu })).toBe(150)
    expect(taxRemaining({ irf: null, tfu: null })).toBeNull()
  })
  it('le dossier commence avec un bien compté ou un montant ajouté', () => {
    expect(hasStarted({ items: [item('a', { included: false })], manual_entries: [] })).toBe(false)
    expect(hasStarted({ items: [item('a')], manual_entries: [] })).toBe(true)
    expect(hasStarted({ items: [], manual_entries: [{}] as TaxDossier['manual_entries'] })).toBe(true)
  })
})

describe('dates', () => {
  it('range les dates et laisse de côté celles qui sont sans objet', () => {
    const g = groupDeadlines([deadline('a', 'done'), deadline('b', 'overdue'), deadline('c', 'upcoming'), deadline('d', 'not_applicable')])
    expect([g.next, g.past, g.done].map(l => l.map(d => d.code))).toEqual([['c'], ['b'], ['a']])
  })
  it('distingue un paiement d\'une déclaration', () => {
    expect(paymentKindOf(deadline('irf_installment_1', 'upcoming'))).toBe('irf_paid')
    expect(paymentKindOf(deadline('tfu_balance', 'upcoming', 'tfu'))).toBe('tfu_paid')
    expect(paymentKindOf(deadline('irf_annual_statement', 'upcoming'))).toBeNull()
    expect(paymentKindOf(deadline('tfu_premises_statement', 'upcoming', 'tfu'))).toBeNull()
    expect(documentOf('irf_annual_statement')).toBe('rent-statement')
    expect(documentOf('tfu_balance')).toBeNull()
  })
})

describe('précisions utiles', () => {
  it('une ligne par bien, une seule pour tous les locataires', () => {
    const s = taxSuggestions({
      items: [item('a'), item('b')],
      missing_info: [missing('taxpayer_type_unknown'), missing('rental_value_unknown', 'a'), missing('city_unknown', 'a'), missing('city_unknown', 'b'), missing('tenant_withholding_unknown', 't1'), missing('tenant_withholding_unknown', 't2'), missing('no_rule_set')]
    })
    expect(s.map(x => x.key)).toEqual(['a', 'b', 'tenants', 'settings'])
  })
  it('parle de la valeur du terrain pour un terrain nu', () => {
    const land = item('t', { land_type: 'unbuilt', name: 'Ouidah' })
    expect(taxSuggestions({ items: [land], missing_info: [missing('rental_value_unknown', 't')] })[0]!.text).toMatch(/^La valeur de «/)
    expect(tfuOrigin(land)).toBe('valeur du terrain à indiquer')
  })
  it('dit d\'où vient la taxe foncière', () => {
    const tfu = item('a').tfu
    const land_type = 'built'
    expect(tfuOrigin({ land_type, tfu })).toBe('valeur locative à indiquer')
    expect(tfuOrigin({ land_type, tfu: { ...tfu, amount: 5, base_origin: 'collected_rent_estimate' } })).toBe("d'après les loyers reçus")
    expect(tfuOrigin({ land_type, tfu: { ...tfu, amount: 5, base_origin: 'rental_value' } })).toBe("d'après la valeur locative")
    expect(tfuOrigin({ land_type, tfu: { ...tfu, amount: 5, notice_amount: 5 } })).toBe("d'après votre avis")
  })
})

describe('saisies', () => {
  it('lit un taux avec une virgule et refuse ce qui n\'en est pas un', () => {
    expect(parseRate('4,5')).toBe(4.5)
    expect(parseRate(' 6 % ')).toBe(6)
    expect(parseRate('')).toBeNull()
    expect(parseRate('120')).toBeUndefined()
    expect(parseRate('six')).toBeUndefined()
  })
  it('lit un montant groupé par trois', () => {
    expect(parseAmount('150 000')).toBe(150000)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('0')).toBeNull()
  })
})
