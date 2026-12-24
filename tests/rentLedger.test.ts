import { describe, expect, it } from 'vitest'
import type { LandlordBookingSummary } from '../app/types/landlordBookings'
import type { LeaseSummary } from '../app/types/tenant'
import { axisLabel, byMonth, groupRows, inPeriod, ledgerTotals, countLabel, matchRows, niceTicks, periodOptions, periodRange, rentCsv, rentCsvName, rentRows, sortRows, stayRows } from '../app/utils/rentLedger'

const inv = (id: string, due: string, status: string, paid_at: string | null = null, amount = '90000.00') => ({ id, due_date: due, status, paid_at, amount })
const lease = (id: string, tenant: string, property: string | null, invoices: ReturnType<typeof inv>[]) => ({
  id, tenant_id: `t-${tenant}`, tenant: { id: `t-${tenant}`, first_name: tenant, last_name: '' }, property: property ? { id: `p-${property}`, name: property } : null, unit: { id: 'u', name: 'Studio' }, invoices
}) as unknown as LeaseSummary

const NOW = new Date(2026, 11, 23, 10)
const rows = sortRows(rentRows([
  lease('l1', 'Awa', 'Étoile', [inv('a', '2026-11-30', 'paid', '2026-12-02T10:00:00.000Z'), inv('b', '2026-12-10', 'overdue'), inv('c', '2026-12-28', 'pending'), inv('x', '2026-12-01', 'cancelled')]),
  lease('l2', 'Yao', null, [inv('d', '2025-06-05', 'paid', '2025-06-05T10:00:00.000Z', '50000.00'), inv('e', '2026-12-05', 'paid', null, 'abc')])
]))

describe('registre des loyers', () => {
  it('range un loyer payé au jour du paiement, écarte l\'annulé et l\'illisible', () => {
    expect(rows.map(r => [r.id, r.day, r.status])).toEqual([['c', '2026-12-28', 'expected'], ['b', '2026-12-10', 'overdue'], ['a', '2026-12-02', 'paid'], ['d', '2025-06-05', 'paid']])
    // Logement sans bien parent : rangé sous son nom ; ni l'un ni l'autre : supprimé.
    expect(rows.at(-1)).toMatchObject({ propertyId: 'logement-u', property: 'Studio', unit: '' })
    expect(rentRows([{ ...lease('l3', 'Zoé', null, [inv('z', '2026-01-01', 'paid')]), unit: null }])[0]!.property).toBe('Bien supprimé')
  })
  it('totaux : l\'attendu ne pèse pas sur la part reçue', () => {
    expect(ledgerTotals(rows)).toEqual({ received: 140000, overdue: 90000, overdueCount: 1, expected: 90000, rate: 60 })
    expect(ledgerTotals([]).rate).toBeNull()
  })
  it('n\'annonce jamais 100 % s\'il manque un loyer', () => {
    const big = { ...rows[2]!, amount: 99_999_999 }, late = { ...rows[1]!, amount: 1 }
    expect(ledgerTotals([big, late]).rate).toBe(99)
  })
  it('filtre et regroupe', () => {
    expect(matchRows(rows, { propertyId: 'p-Étoile', tenantId: '' })).toHaveLength(3)
    expect(matchRows(rows, { propertyId: 'p-Étoile', tenantId: 't-Yao' })).toHaveLength(0)
    expect(groupRows(rows, 'tenant').map(g => [g.name, g.received, g.overdue])).toEqual([['Awa', 90000, 90000], ['Yao', 50000, 0]])
  })
})

describe('séjours', () => {
  const stay = (id: string, o: object = {}) => ({ id, unit_id: 'u7', tenant_id: 't-Ibrahim', check_in: '2026-12-20', check_out: '2026-12-23', total_price: '30000.00', status: 'confirmed', created_at: '2026-11-10T10:00:00.000Z', tenant: { id: 't', first_name: 'Ibrahim' }, unit: { id: 'u7', name: 'Studio vue mer', property_id: 'p7' }, ...o }) as LandlordBookingSummary
  const names = new Map([['p7', 'Océane']])
  it('compte ce qui revient au propriétaire, sans la part encore retenue', () => {
    const [r] = stayRows([stay('s', { discount_amount: '3000', retained_amount: '5400' })], names)
    expect(r).toMatchObject({ day: '2026-11-10', due: '2026-12-20', until: '2026-12-23', amount: 27000, held: 5400, property: 'Océane', unit: 'Studio vue mer', to: '/pro/reservations/s' })
    expect(ledgerTotals([r!])).toMatchObject({ received: 21600, expected: 5400, overdue: 0, rate: null })
    expect(stayRows([stay('s', { retained_amount: '6000', retention_released_at: '2026-12-24' })], names)[0]).toMatchObject({ amount: 30000, held: 0 })
  })
  it('sans nom de bien, le nom du logement n\'est pas répété', () => {
    expect(stayRows([stay('s')], new Map())[0]).toMatchObject({ propertyId: 'p7', property: 'Studio vue mer', unit: '' })
  })
  it('écarte ce qui n\'a pas été payé ou a été remboursé en entier', () => {
    expect(stayRows([stay('a', { status: 'pending_payment' }), stay('b', { status: 'cancelled' }), stay('c', { status: 'cancelled', cancelled_at: '2026-11-12', refunded_amount: '30000.00' })], names)).toEqual([])
  })
  it('annulé tard : garde la première nuit, parrainage déduit', () => {
    const late = { status: 'cancelled', cancelled_at: '2026-12-19', refunded_amount: '20000.00', retained_amount: '6000' }
    expect(stayRows([stay('d', late)], names)[0]).toMatchObject({ amount: 10000, held: 0, cancelled: true })
    expect(stayRows([stay('d', { ...late, reward_amount: '3000' })], names)[0]!.amount).toBe(9000)
  })
  it('un séjour n\'embellit pas la part de loyers reçue', () => {
    expect(ledgerTotals([...rows, ...stayRows([stay('s')], names)])).toMatchObject({ received: 170000, rate: 60 })
  })
  it('se compte et se filtre à part', () => {
    const mixed = [...rows, ...stayRows([stay('s')], names)]
    expect(countLabel(mixed)).toBe('4 loyers et 1 séjour')
    expect(matchRows(mixed, { propertyId: '', tenantId: '', kind: 'stay' })).toHaveLength(1)
    expect(rentCsv(mixed.slice(-1)).split('\r\n')[1]).toBe('Séjour;20/12/2026;23/12/2026;10/11/2026;Ibrahim;Océane;Studio vue mer;30000;30000;Payé')
  })
})

describe('périodes', () => {
  it('12 mois, 3 mois, ce mois et une année', () => {
    expect(periodRange('12-mois', NOW)).toMatchObject({ from: '2026-01-01', to: '2026-12-31' })
    expect(periodRange('3-mois', new Date(2027, 0, 31)).months).toEqual(['2026-11', '2026-12', '2027-01'])
    expect(periodRange('mois', new Date(2028, 1, 29))).toEqual({ from: '2028-02-01', to: '2028-02-29', months: ['2028-02'] })
    expect(periodRange('2025', NOW).months).toHaveLength(12)
    expect(periodRange('2027', new Date(2027, 2, 5)).months).toEqual(['2027-01', '2027-02', '2027-03'])
  })
  it('une valeur inconnue revient aux 12 derniers mois', () => {
    expect(periodRange('n\'importe quoi', NOW)).toEqual(periodRange('12-mois', NOW))
  })
  it('propose les années qui ont des loyers', () => {
    expect(periodOptions(rows, NOW).map(o => o.value)).toEqual(['12-mois', '3-mois', 'mois', '2026', '2025'])
  })
  it('les mois du graphique ont le même total que la période', () => {
    const p = periodRange('2026', NOW), list = inPeriod(rows, p)
    const months = byMonth(list, p.months)
    expect(months.reduce((s, m) => s + m.received, 0)).toBe(ledgerTotals(list).received)
    expect(months.at(-1)).toEqual({ month: '2026-12', received: 90000, overdue: 90000 })
  })
})

describe('graphique', () => {
  it('graduations rondes', () => {
    expect(niceTicks(0)).toEqual([0])
    expect(niceTicks(300000)).toEqual([0, 100000, 200000, 300000])
    expect(niceTicks(410000).at(-1)).toBeGreaterThanOrEqual(410000)
    expect(axisLabel(100000, 300000)).toBe('100\u00a0000')
    expect(axisLabel(500000, 2000000)).toBe('0,5\u00a0M')
  })
})

describe('export', () => {
  it('se lit dans Excel en français', () => {
    const lines = rentCsv(rows).split('\r\n')
    expect(lines[0]).toBe('\uFEFFType;Échéance ou arrivée;Départ;Payé le;Locataire;Bien;Logement;Montant (FCFA);Reçu (FCFA);Statut')
    expect(lines[3]).toBe('Loyer;30/11/2026;;02/12/2026;Awa;Étoile;Studio;90000;90000;Payé')
  })
  it('protège les séparateurs et neutralise une formule', () => {
    const csv = rentCsv([{ ...rows[0]!, tenant: '=HYPERLINK("x")', property: 'A;B' }])
    expect(csv).toContain(`"'=HYPERLINK(""x"")";"A;B"`)
  })
  it('nomme le fichier d\'après le filtre', () => {
    expect(rentCsvName('2026', 'Résidence Étoile', '')).toBe('comptabilite-2026-residence-etoile.csv')
    expect(rentCsvName('12-mois')).toBe('comptabilite-12-mois.csv')
  })
})
