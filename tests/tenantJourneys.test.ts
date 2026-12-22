import { describe, expect, it } from 'vitest'
import type { BookingSummary, HousingRequestSummary, LeaseSummary, RentalRequestSummary, VisitSummary, WaitlistEntry } from '../app/types/tenant'
import { buildJourneys, currentArtifact, splitJourneys } from '../app/utils/tenantJourneys'

const NOW = new Date('2026-12-09T12:00:00')
const unit = { id: 'u1', name: 'Studio A', price: '60000', property_id: 'p1', property: { id: 'p1', name: 'Résidence Soleil', address: 'Fidjrossè' } }

function visit(o: Partial<VisitSummary> = {}): VisitSummary {
  return { id: 'v1', unit_id: 'u1', status: 'pending', requested_at: '2026-12-12T10:00:00', confirmed_at: null, note: null, created_at: '2026-12-01T09:00:00', unit, ...o }
}
function request(o: Partial<RentalRequestSummary> = {}): RentalRequestSummary {
  return { id: 'r1', unit_id: 'u1', tenant_id: 't1', status: 'pending', message: null, desired_move_in_at: null, created_at: '2026-12-03T09:00:00', responded_at: null, conversation_id: null, unit, ...o }
}
function lease(o: Partial<LeaseSummary> = {}): LeaseSummary {
  return {
    id: 'l1', status: 'pending_signature', signed_rent: '60000', deposit_amount: '120000', start_date: '2027-01-01', end_date: null,
    auto_debit_enabled: false, contract_type: 'standard', tenant: { id: 't1' }, landlord: { id: 'o1' },
    property: { id: 'p1', name: 'Résidence Soleil' }, unit: { id: 'u1', name: 'Studio A' }, created_at: '2026-12-05T09:00:00', ...o
  }
}
function booking(o: Partial<BookingSummary> = {}): BookingSummary {
  return { id: 'b1', unit_id: 'u2', check_in: '2026-12-20', check_out: '2026-12-23', nights: 3, total_price: '45000', status: 'confirmed', expires_at: null, extended_from_booking_id: null, retained_amount: null, retention_released_at: null, unit: { id: 'u2', name: 'Chambre meublée' }, ...o }
}
function housing(o: Partial<HousingRequestSummary> = {}): HousingRequestSummary {
  return { id: 'h1', description: 'Cherche un 2 pièces', status: 'open', response_count: 0, created_at: '2026-11-20T09:00:00', desired_billing_frequency: 'monthly', city: { id: 'c1', name: 'Cotonou' }, ...o }
}

describe('location : une ligne par logement, à son étape la plus avancée', () => {
  it('visite demandée → en attente du propriétaire', () => {
    const [j] = buildJourneys({ visits: [visit()] }, NOW)
    expect(j).toMatchObject({ kind: 'location', urgency: 'waiting', title: 'Studio A — Résidence Soleil', subtitle: 'Fidjrossè', to: '/locataire/visites?visit=v1' })
    expect(j!.steps.map(s => s.state)).toEqual(['current', 'todo', 'todo', 'todo'])
  })
  it('visite confirmée à venir → à venir, sans action', () => {
    const [j] = buildJourneys({ visits: [visit({ status: 'confirmed', confirmed_at: '2026-12-12T10:30:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'upcoming', action: null })
    expect(j!.status).toContain('10 h 30')
  })
  it('visite faite → candidater depuis l’annonce', () => {
    const [j] = buildJourneys({ visits: [visit({ status: 'completed', requested_at: '2026-12-05T10:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'action', action: { label: 'Candidater', to: '/biens/p1?unit=u1&candidature=1' } })
    expect(j!.steps.map(s => s.state)).toEqual(['done', 'current', 'todo', 'todo'])
  })
  it('visite puis candidature : la candidature l’emporte, la visite non faite est sautée', () => {
    const [j] = buildJourneys({ visits: [visit()], requests: [request()] }, NOW)
    expect(j).toMatchObject({ urgency: 'waiting', to: '/locataire/candidatures?request=r1' })
    expect(j!.steps.map(s => s.state)).toEqual(['skipped', 'current', 'todo', 'todo'])
  })
  it('bail à signer, puis caution et avance à payer : des actions', () => {
    const toSign = buildJourneys({ requests: [request({ status: 'accepted' })], leases: [lease()] }, NOW)[0]!
    expect(toSign).toMatchObject({ urgency: 'action', action: { label: 'Signer le bail', to: '/locataire/bail?lease=l1&sign=1' } })
    expect(toSign.steps.map(s => s.state)).toEqual(['skipped', 'done', 'current', 'todo'])
    const toPay = buildJourneys({ leases: [lease({ status: 'signed' })] }, NOW)[0]!
    expect(toPay).toMatchObject({ urgency: 'action', action: { label: 'Payer', to: '/locataire/bail?lease=l1#paiement-entree' }, to: '/locataire/bail?lease=l1' })
    expect(toPay.steps.map(s => s.state)).toEqual(['skipped', 'skipped', 'done', 'current'])
  })
  it('bail actif → démarche aboutie', () => {
    const [j] = buildJourneys({ leases: [lease({ status: 'active', entry_paid_at: '2026-12-06T09:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'done', action: null })
  })
  it('candidature refusée après une visite faite → démarche arrêtée', () => {
    const [j] = buildJourneys({ visits: [visit({ status: 'completed', requested_at: '2026-12-02T10:00:00' })], requests: [request({ status: 'rejected' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'closed', status: 'Candidature non retenue.' })
  })
  it('nouvelle visite après un refus → la démarche reprend', () => {
    const [j] = buildJourneys({ requests: [request({ status: 'rejected' })], visits: [visit({ created_at: '2026-12-08T09:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'waiting', to: '/locataire/visites?visit=v1' })
  })
  it('visite restée sans réponse et passée → arrêtée', () => {
    const [j] = buildJourneys({ visits: [visit({ requested_at: '2026-12-02T10:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'closed' })
  })
})

describe('séjour', () => {
  it('à payer → action avec l’heure limite', () => {
    const [j] = buildJourneys({ bookings: [booking({ status: 'pending_payment', expires_at: '2026-12-09T12:10:00' })] }, NOW)
    expect(j).toMatchObject({ kind: 'sejour', urgency: 'action', action: { label: 'Payer', to: '/locataire/reservations?booking=b1&pay=1' }, to: '/locataire/reservations?booking=b1' })
    expect(j!.status).toContain('12 h 10')
  })
  it('délai dépassé → arrêté', () => {
    const [j] = buildJourneys({ bookings: [booking({ status: 'pending_payment', expires_at: '2026-12-09T11:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'closed' })
  })
  it('payé à venir, en cours, terminé', () => {
    expect(buildJourneys({ bookings: [booking()] }, NOW)[0]).toMatchObject({ urgency: 'upcoming' })
    expect(buildJourneys({ bookings: [booking({ check_in: '2026-12-08', check_out: '2026-12-11' })] }, NOW)[0]).toMatchObject({ urgency: 'upcoming', status: 'Séjour en cours : départ le 11 décembre.' })
    expect(buildJourneys({ bookings: [booking({ check_in: '2026-11-01', check_out: '2026-11-03' })] }, NOW)[0]).toMatchObject({ urgency: 'done' })
  })
})

describe('demande de logement', () => {
  it('sans proposition → en attente ; avec propositions → à regarder', () => {
    expect(buildJourneys({ housingRequests: [housing()] }, NOW)[0]).toMatchObject({ kind: 'demande', urgency: 'waiting', title: 'Location à Cotonou', subtitle: null })
    expect(buildJourneys({ housingRequests: [housing({ neighborhood: { id: 'n1', name: 'Fidjrossè' }, budget_max: '90000' })] }, NOW)[0]!.subtitle).toMatch(/^Cotonou · jusqu'à 90/)
    expect(buildJourneys({ housingRequests: [housing({ response_count: 2 })] }, NOW)[0]).toMatchObject({ urgency: 'action', action: { label: 'Voir les propositions' } })
    expect(buildJourneys({ housingRequests: [housing({ status: 'closed' })] }, NOW)[0]).toMatchObject({ urgency: 'closed' })
  })
})

describe('tri et regroupement', () => {
  it('à faire d’abord, puis en attente, à venir, terminées', () => {
    const list = buildJourneys({
      bookings: [booking(), booking({ id: 'b2', status: 'pending_payment', expires_at: '2026-12-09T12:10:00' })],
      visits: [visit()],
      housingRequests: [housing({ status: 'closed' })]
    }, NOW)
    expect(list.map(j => j.urgency)).toEqual(['action', 'waiting', 'upcoming', 'closed'])
    const { todo, ongoing, finished } = splitJourneys(list)
    expect([todo.length, ongoing.length, finished.length]).toEqual([1, 2, 1])
  })
  it('à venir : la date la plus proche d’abord', () => {
    const list = buildJourneys({ bookings: [booking({ id: 'late', check_in: '2027-01-10', check_out: '2027-01-12' }), booking({ id: 'soon' })] }, NOW)
    expect(list.map(j => j.key)).toEqual(['sejour-soon', 'sejour-late'])
  })
  it('rien → aucune démarche ; un logement sans pièce n’existe pas', () => {
    expect(buildJourneys({}, NOW)).toEqual([])
    expect(currentArtifact([])).toBeNull()
  })
})

describe('liste d\'attente', () => {
  function waitEntry(o: Partial<WaitlistEntry> = {}): WaitlistEntry {
    return { id: 'w1', unit_id: 'u9', message: '', notified_at: null, created_at: '2026-11-28T09:00:00', unit: { id: 'u9', name: 'Villa 3 chambres', price: '150000', unit_status: 'occupied', property_id: 'p9' } as WaitlistEntry['unit'], ...o }
  }

  it('inscrit, pas encore prévenu → en attente, sans action', () => {
    const [j] = buildJourneys({ waitlist: [waitEntry()] }, NOW)
    expect(j).toMatchObject({ kind: 'attente', urgency: 'waiting', action: null, title: 'Villa 3 chambres', to: '/biens/p9?unit=u9' })
    expect(j!.subtitle).toBe('Inscrit le 28 novembre')
  })
  it('prévenu que le logement s\'est libéré → à faire, avec l\'annonce', () => {
    const [j] = buildJourneys({ waitlist: [waitEntry({ notified_at: '2026-12-08T09:00:00' })] }, NOW)
    expect(j).toMatchObject({ urgency: 'action', action: { label: "Voir l'annonce", to: '/biens/p9?unit=u9' } })
  })
  it('sans bien connu, renvoie vers la recherche et ne propose pas d\'annonce', () => {
    const [j] = buildJourneys({ waitlist: [waitEntry({ notified_at: '2026-12-08T09:00:00', unit: { id: 'u9', name: 'Villa', price: '1', unit_status: 'available' } })] }, NOW)
    expect(j).toMatchObject({ action: null, to: '/recherche' })
  })
  it('pas de ligne en double pour un logement déjà visité ou demandé', () => {
    const list = buildJourneys({ visits: [visit()], waitlist: [waitEntry({ unit_id: 'u1' })] }, NOW)
    expect(list.map(j => j.kind)).toEqual(['location'])
  })
})
