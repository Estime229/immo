import { describe, expect, it } from 'vitest'
import { buildHomeTodos, buildNextSteps, currentLeases, findLateLeaseInvoice, findUpcomingLeaseInvoice, upcomingRentStepKey } from '../app/utils/tenantDashboard'
import { buildJourneys } from '../app/utils/tenantJourneys'
import type { BookingSummary, HousingRequestSummary, LeaseSummary, VisitSummary, WaitlistEntry } from '../app/types/tenant'

function lease(overrides: Partial<LeaseSummary> = {}): LeaseSummary {
  return {
    id: 'l1',
    status: 'active',
    monthly_rent: '75000.00',
    deposit_amount: '150000.00',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    auto_debit_enabled: false,
    contract_type: 'standard',
    tenant: { id: 't1' },
    landlord: { id: 'll1' },
    property: { id: 'p1', name: 'Résidence Étoile' },
    unit: { id: 'u1', name: 'Unité A2' },
    invoices: [],
    ...overrides
  }
}

describe('findLateLeaseInvoice', () => {
  it('trouve une facture impayée et échue', () => {
    const leases = [
      lease({
        invoices: [{ id: 'inv1', amount: '75000.00', due_date: '2026-01-05', status: 'pending' }]
      })
    ]
    const result = findLateLeaseInvoice(leases, new Date('2026-02-01'))
    expect(result?.invoice.id).toBe('inv1')
  })

  it('ignore une facture payée même si sa date est passée', () => {
    const leases = [
      lease({ invoices: [{ id: 'inv1', amount: '75000.00', due_date: '2026-01-05', status: 'paid' }] })
    ]
    expect(findLateLeaseInvoice(leases, new Date('2026-02-01'))).toBeNull()
  })

  it('ignore une facture impayée mais pas encore échue', () => {
    const leases = [
      lease({ invoices: [{ id: 'inv1', amount: '75000.00', due_date: '2026-03-05', status: 'pending' }] })
    ]
    expect(findLateLeaseInvoice(leases, new Date('2026-02-01'))).toBeNull()
  })

  it('retourne null sans bail', () => {
    expect(findLateLeaseInvoice([])).toBeNull()
  })

  it('une échéance due aujourd\'hui n\'est pas encore en retard (même règle que l\'échéancier)', () => {
    const leases = [lease({ invoices: [{ id: 'inv1', amount: '75000.00', due_date: '2026-11-25', status: 'pending' }] })]
    expect(findLateLeaseInvoice(leases, new Date('2026-11-25T18:00:00'))).toBeNull()
    expect(findLateLeaseInvoice(leases, new Date('2026-11-26T08:00:00'))?.invoice.id).toBe('inv1')
  })
})

describe('findUpcomingLeaseInvoice', () => {
  // Heure locale : les échéances se comparent au jour local, comme dans l'échéancier.
  const now = new Date('2026-11-25T10:00:00')

  it('trouve une échéance payable due dans les 7 jours', () => {
    const leases = [lease({ invoices: [{ id: 'inv1', amount: '90000.00', due_date: '2026-11-30', status: 'pending' }] })]
    expect(findUpcomingLeaseInvoice(leases, now)?.invoice.id).toBe('inv1')
  })

  it('compte le jour même et le 7e jour, pas au-delà', () => {
    const today = [lease({ invoices: [{ id: 'a', amount: '1', due_date: '2026-11-25', status: 'pending' }] })]
    const day7 = [lease({ invoices: [{ id: 'b', amount: '1', due_date: '2026-12-02', status: 'pending' }] })]
    const day8 = [lease({ invoices: [{ id: 'c', amount: '1', due_date: '2026-12-03', status: 'pending' }] })]
    expect(findUpcomingLeaseInvoice(today, now)?.invoice.id).toBe('a')
    expect(findUpcomingLeaseInvoice(day7, now)?.invoice.id).toBe('b')
    expect(findUpcomingLeaseInvoice(day8, now)).toBeNull()
    expect(findUpcomingLeaseInvoice(day8, now, 10)?.invoice.id).toBe('c')
  })

  it('ignore une échéance déjà échue, payée, annulée ou marquée en retard par le serveur', () => {
    const leases = [lease({
      invoices: [
        { id: 'late', amount: '1', due_date: '2026-11-24', status: 'pending' },
        { id: 'paid', amount: '1', due_date: '2026-11-27', status: 'paid' },
        { id: 'cancelled', amount: '1', due_date: '2026-11-27', status: 'cancelled' },
        { id: 'overdue', amount: '1', due_date: '2026-11-27', status: 'overdue' }
      ]
    })]
    expect(findUpcomingLeaseInvoice(leases, now)).toBeNull()
  })

  it("ignore une échéance encore en attente sur un bail qui n'est pas actif", () => {
    const pending = [{ id: 'inv1', amount: '90000.00', due_date: '2026-11-30', status: 'pending' as const }]
    for (const status of ['signed', 'pending_signature', 'terminated'] as const) {
      expect(findUpcomingLeaseInvoice([lease({ status, invoices: pending })], now)).toBeNull()
    }
    expect(findUpcomingLeaseInvoice([lease({ status: 'active', invoices: pending })], now)?.invoice.id).toBe('inv1')
  })

  it('garde un paiement partiel à venir (le reste est dû)', () => {
    const leases = [lease({ invoices: [{ id: 'part', amount: '90000.00', due_date: '2026-11-28', status: 'partially_paid' }] })]
    expect(findUpcomingLeaseInvoice(leases, now)?.invoice.id).toBe('part')
  })

  it('choisit la plus proche, tous baux confondus, quel que soit l\'ordre de l\'API', () => {
    const leases = [
      lease({ id: 'l1', invoices: [{ id: 'far', amount: '1', due_date: '2026-12-01', status: 'pending' }] }),
      lease({ id: 'l2', invoices: [{ id: 'later', amount: '1', due_date: '2026-11-30', status: 'pending' }, { id: 'near', amount: '1', due_date: '2026-11-27', status: 'pending' }] })
    ]
    const found = findUpcomingLeaseInvoice(leases, now)
    expect(found?.invoice.id).toBe('near')
    expect(found?.lease.id).toBe('l2')
  })

  it('ne se confond jamais avec le loyer en retard', () => {
    const leases = [lease({ invoices: [{ id: 'late', amount: '1', due_date: '2026-11-20', status: 'pending' }, { id: 'next', amount: '1', due_date: '2026-11-29', status: 'pending' }] })]
    expect(findLateLeaseInvoice(leases, now)?.invoice.id).toBe('late')
    expect(findUpcomingLeaseInvoice(leases, now)?.invoice.id).toBe('next')
  })

  it('retourne null sans bail ni échéance', () => {
    expect(findUpcomingLeaseInvoice([], now)).toBeNull()
    expect(findUpcomingLeaseInvoice([lease({ invoices: undefined })], now)).toBeNull()
  })
})

describe('buildNextSteps', () => {
  const empty = { leases: [], bookings: [], housingRequests: [], waitlist: [] }

  it('propose de signer un bail en attente de signature', () => {
    const steps = buildNextSteps({ ...empty, leases: [lease({ status: 'pending_signature' })] })
    expect(steps).toHaveLength(1)
    expect(steps[0]!.cta).toBe('Signer')
    // « Signer » ouvre la fenêtre de signature, pas seulement la page du bail.
    expect(steps[0]!.to).toMatch(/[?&]sign=1$/)
  })

  it('propose de payer l\'entrée pour un bail signé mais pas encore actif (pas de doublon avec "actif")', () => {
    const steps = buildNextSteps({ ...empty, leases: [lease({ status: 'signed' })] })
    expect(steps).toHaveLength(1)
    expect(steps[0]!.label).toContain("Payer la caution et l'avance")
    expect(steps[0]!.to).toMatch(/#paiement-entree$/)
  })

  it('ne propose rien pour un bail déjà actif sans échéance proche', () => {
    const steps = buildNextSteps({ ...empty, leases: [lease({ status: 'active' })] })
    expect(steps).toHaveLength(0)
    const far = lease({ status: 'active', invoices: [{ id: 'inv1', amount: '90000.00', due_date: '2026-12-20', status: 'pending' }] })
    expect(buildNextSteps({ ...empty, leases: [far] }, new Date('2026-11-25T10:00:00'))).toHaveLength(0)
  })

  it('propose de payer le loyer à venir d\'un bail actif, vers le paiement de cette échéance', () => {
    const active = lease({ status: 'active', invoices: [{ id: 'inv9', amount: '90000.00', due_date: '2026-11-30', status: 'pending' }] })
    const steps = buildNextSteps({ ...empty, leases: [active] }, new Date('2026-11-25T10:00:00'))
    expect(steps).toHaveLength(1)
    expect(steps[0]!.key).toBe(upcomingRentStepKey('inv9'))
    expect(steps[0]!.kind).toBe('pay')
    expect(steps[0]!.to).toBe('/locataire/bail?lease=l1&pay=inv9')
    expect(steps[0]!.label).toContain('Unité A2')
    expect(steps[0]!.hint).toMatch(/90\s000 F/)
  })

  it('ne propose pas de loyer à venir pour un loyer déjà en retard (la bannière s\'en charge)', () => {
    const active = lease({ status: 'active', invoices: [{ id: 'inv9', amount: '90000.00', due_date: '2026-11-20', status: 'pending' }] })
    expect(buildNextSteps({ ...empty, leases: [active] }, new Date('2026-11-25T10:00:00'))).toHaveLength(0)
  })

  it('propose de payer une réservation en attente de paiement', () => {
    const booking: BookingSummary = {
      id: 'b1', unit_id: 'u1', check_in: '2026-09-20', check_out: '2026-09-22', nights: 2,
      total_price: '44000.00', status: 'pending_payment', unit: { id: 'u1', name: 'Studio B1' }
    }
    const steps = buildNextSteps({ ...empty, bookings: [booking] })
    expect(steps).toHaveLength(1)
    expect(steps[0]!.cta).toBe('Payer')
    expect(steps[0]!.to).toBe('/locataire/reservations/b1?pay=1')
  })

  it('signale une place de liste d\'attente disponible seulement si on a été prévenu et qu\'elle est toujours libre', () => {
    const notNotified: WaitlistEntry = {
      id: 'w1', unit_id: 'u1', message: '', notified_at: null, created_at: '2026-07-01',
      unit: { id: 'u1', name: 'Studio Calavi', price: '40000.00', unit_status: 'occupied' }
    }
    const notified: WaitlistEntry = { ...notNotified, id: 'w2', notified_at: '2026-09-01T00:00:00.000Z', unit: { ...notNotified.unit, unit_status: 'available' } }

    expect(buildNextSteps({ ...empty, waitlist: [notNotified] })).toHaveLength(0)
    expect(buildNextSteps({ ...empty, waitlist: [notified] })).toHaveLength(1)
    expect(buildNextSteps({ ...empty, waitlist: [{ ...notified, unit: notNotified.unit }] })).toHaveLength(0)
  })

  it('signale les réponses reçues à une demande de logement ouverte', () => {
    const hr: HousingRequestSummary = { id: 'hr1', description: 'Studio à Fidjrossè', status: 'open', response_count: 3, created_at: '2026-07-01' }
    const steps = buildNextSteps({ ...empty, housingRequests: [hr] })
    expect(steps[0]!.label).toContain('3 réponses')
    expect(steps[0]!.to).toBe('/locataire/demandes/hr1')
  })

  it('cumule les étapes de plusieurs sources', () => {
    const steps = buildNextSteps({
      leases: [lease({ status: 'pending_signature' })],
      bookings: [{ id: 'b1', unit_id: 'u1', check_in: '2026-09-20', check_out: '2026-09-22', nights: 2, total_price: '44000.00', status: 'pending_payment', unit: { id: 'u1', name: 'Studio B1' } }],
      housingRequests: [],
      waitlist: []
    })
    expect(steps).toHaveLength(2)
  })
})

describe('buildHomeTodos', () => {
  const now = new Date('2026-12-22T10:00:00')
  const empty = { leases: [], bookings: [], housingRequests: [], waitlist: [], inventorySteps: [], journeys: [] }
  const inv = (id: string, due_date: string) => ({ id, amount: '75000.00', due_date, status: 'pending' as const })
  const booking = (o: Partial<BookingSummary>) => ({ id: 'b1', unit_id: 'u9', status: 'confirmed', check_in: '2026-12-20', check_out: '2026-12-28', nights: 8, expires_at: null, unit: { id: 'u9', name: 'Studio' }, ...o }) as BookingSummary

  it('met le séjour à payer, puis le retard, devant une signature et un loyer à venir', () => {
    const todos = buildHomeTodos({
      ...empty,
      leases: [
        lease({ id: 'l2', status: 'pending_signature' }),
        lease({ id: 'l1', invoices: [inv('futur', '2026-12-26'), inv('retard2', '2026-12-05'), inv('retard1', '2026-11-05')] })
      ],
      bookings: [booking({ status: 'pending_payment', expires_at: '2026-12-22T10:10:00' })]
    }, now)
    expect(todos.map(t => t.key)).toEqual(['booking-pay-b1', 'lease-late-retard1', 'lease-sign-l2', 'lease-rent-futur'])
    expect(todos[1]).toMatchObject({ late: true, to: '/locataire/bail?lease=l1&pay=retard1' })
  })

  it("ne compte pas un séjour en cours comme une chose à faire", () => {
    expect(buildHomeTodos({ ...empty, bookings: [booking({})] }, now)).toEqual([])
  })

  it('reprend la candidature à envoyer après une visite, sans répéter le bail à signer', () => {
    const leases = [lease({ id: 'l2', status: 'pending_signature' })]
    const visits = [{ id: 'v1', unit_id: 'u7', status: 'completed', requested_at: '2026-12-18T10:00:00', confirmed_at: '2026-12-18T10:00:00', created_at: '2026-12-15T10:00:00', unit: { id: 'u7', name: 'Studio B', property_id: 'p7', property: { id: 'p7', name: 'Soleil' } } }] as unknown as VisitSummary[]
    const todos = buildHomeTodos({ ...empty, leases, journeys: buildJourneys({ visits, leases }, now) }, now)
    expect(todos.map(t => t.kind)).toEqual(['sign', 'apply'])
    expect(todos[1]!.to).toBe('/biens/p7?unit=u7&candidature=1')
  })
})

describe('currentLeases', () => {
  it('ne garde que les logements habités', () => {
    const list = [lease({ id: 'a' }), lease({ id: 'b', status: 'draft' }), lease({ id: 'c', status: 'signed' }), lease({ id: 'd', status: 'terminated' }), lease({ id: 'e', renewal_intent: 'leave' })]
    expect(currentLeases(list).map(l => l.id)).toEqual(['a', 'e'])
  })
})
