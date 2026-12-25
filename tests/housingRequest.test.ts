import { describe, expect, it } from 'vitest'
import {
  answeredFromResponses, budgetFit, daysAgoLabel, hasOpenRequestFilter, notificationTarget, openRequestFilterHint, openRequestFilters, requestBudgetLabel, requestCriteria, requestState, requestTitle,
  validateRequestForm, type OpenRequestCriteria
} from '../app/utils/housingRequest'

const base = { description: 'Studio meublé à Cotonou', budgetMin: '', budgetMax: '', moveInDate: '', minBedrooms: '' }

describe('validateRequestForm — contrôles absents de l\'API (constaté en live)', () => {
  it('exige une description, 2000 caractères max', () => {
    expect(validateRequestForm({ ...base, description: '  ' }, '2026-09-27')).toMatch(/Décrivez/)
    expect(validateRequestForm({ ...base, description: 'a'.repeat(2001) }, '2026-09-27')).toMatch(/2000/)
  })
  it('refuse un budget minimum supérieur au maximum (l\'API l\'acceptait)', () => {
    expect(validateRequestForm({ ...base, budgetMin: '90000', budgetMax: '50000' }, '2026-09-27')).toMatch(/dépasse/)
    expect(validateRequestForm({ ...base, budgetMin: '50 000', budgetMax: '90000' }, '2026-09-27')).toBeNull()
  })
  it('refuse une date d\'emménagement passée (l\'API l\'acceptait)', () => {
    expect(validateRequestForm({ ...base, moveInDate: '2025-01-01' }, '2026-09-27')).toMatch(/passée/)
    expect(validateRequestForm({ ...base, moveInDate: '2026-09-27' }, '2026-09-27')).toBeNull()
  })
  it('refuse les nombres non entiers', () => {
    expect(validateRequestForm({ ...base, minBedrooms: '1.5' }, '2026-09-27')).toMatch(/entier/)
  })
})

describe('requestBudgetLabel', () => {
  it('formate les trois cas', () => {
    expect(requestBudgetLabel({ budget_min: '40000', budget_max: '50000' })).toBe('40 000 F – 50 000 F')
    expect(requestBudgetLabel({ budget_min: null, budget_max: '50000' })).toBe("jusqu'à 50 000 F")
    expect(requestBudgetLabel({ budget_min: '40000', budget_max: null })).toBe('à partir de 40 000 F')
    expect(requestBudgetLabel({ budget_min: null, budget_max: null })).toBeNull()
  })
})

describe('budgetFit', () => {
  it('situe un logement par rapport au budget', () => {
    expect(budgetFit(45000, { budget_min: '40000', budget_max: '50000' })).toBe('in')
    expect(budgetFit(70000, { budget_min: '40000', budget_max: '50000' })).toBe('above')
    expect(budgetFit(30000, { budget_min: '40000', budget_max: '50000' })).toBe('below')
    expect(budgetFit(30000, { budget_min: null, budget_max: null })).toBeNull()
  })
  it('ne compare pas un budget à la nuit avec un loyer mensuel', () => {
    expect(budgetFit(70000, { budget_min: '90000', budget_max: '120000', desired_billing_frequency: 'daily' })).toBeNull()
    expect(budgetFit(70000, { budget_min: '90000', budget_max: '120000', desired_billing_frequency: 'monthly' })).toBe('below')
  })
})

describe('notificationTarget', () => {
  it('ouvre la demande concernée (métadonnées vérifiées en live)', () => {
    expect(notificationTarget({ metadata: { housing_request_id: 'hr-1', response_id: 'r-1' } })).toBe('/locataire/demandes/hr-1')
    // Annonce d'une nouvelle demande aux propriétaires : pas de `response_id`, quel que soit l'espace ouvert.
    expect(notificationTarget({ metadata: { housing_request_id: 'hr-1' } })).toBe('/pro/demandes/hr-1')
    expect(notificationTarget({ metadata: null })).toBeNull()
    expect(notificationTarget({})).toBeNull()
  })
  it('réservation : vers la page réservations de l\'espace courant', () => {
    expect(notificationTarget({ metadata: { bookingId: 'b-1', amount: '30000.00' } }, 'pro')).toBe('/pro/reservations/b-1')
    expect(notificationTarget({ metadata: { bookingId: 'b-1' } })).toBe('/locataire/reservations/b-1')
  })
  it('intervention et partenariat d\'artisan (métadonnées live : artisan_request_id, partnership_id)', () => {
    expect(notificationTarget({ metadata: { msgKey: 'artisan_request_created', artisan_request_id: 'ar-1' } }, 'artisan')).toBe('/artisan/missions?request=ar-1')
    expect(notificationTarget({ metadata: { artisan_request_id: 'ar-1', public_posting_id: 'pp-1' } }, 'pro')).toBe('/pro/artisans?request=ar-1')
    expect(notificationTarget({ metadata: { partnership_id: 'p-1' } }, 'artisan')).toBe('/artisan/partenaires')
    expect(notificationTarget({ metadata: { partnership_id: 'p-1' } }, 'pro')).toBe('/pro/artisans?tab=partenariats')
  })
  it('mandat et équipe (métadonnées : mandate_id, memberId/teamId)', () => {
    // Page Mandats retirée de l'espace propriétaire (version limitée aux propriétaires) : plus de lien.
    expect(notificationTarget({ metadata: { msgKey: 'mandate_invitation', mandate_id: 'md-1' } })).toBeNull()
    expect(notificationTarget({ metadata: { memberId: 'm-1', teamId: 't-1' } })).toBe('/pro/equipe')
  })
  it('candidature retenue ou non (métadonnée live : requestId)', () => {
    expect(notificationTarget({ metadata: { requestId: 'r-1' } })).toBe('/locataire/candidatures?request=r-1')
    expect(notificationTarget({ metadata: { requestId: 'r-1' } }, 'pro')).toBe('/pro/candidatures/r-1')
  })
  it('bail et état des lieux (métadonnées live : leaseId, inventoryId)', () => {
    expect(notificationTarget({ metadata: { leaseId: 'l-1', amount: 10000 } }, 'pro')).toBe('/pro/baux/l-1')
    expect(notificationTarget({ metadata: { leaseId: 'l-1' } })).toBe('/locataire/bail?lease=l-1')
    expect(notificationTarget({ metadata: { inventoryId: 'i-1' } }, 'pro')).toBe('/pro/edl?inventory=i-1')
    expect(notificationTarget({ metadata: { inventoryId: 'i-1' } })).toBe('/locataire/edl?inventory=i-1')
  })
  it('visite : vers la page visites de l\'espace courant', () => {
    expect(notificationTarget({ metadata: { visitId: 'v-1' } }, 'pro')).toBe('/pro/visites/v-1')
    expect(notificationTarget({ metadata: { visitId: 'v-1' } })).toBe('/locataire/visites/v-1')
  })
  it('message, signalement et recharge (métadonnées live, Lot 55)', () => {
    const message = { metadata: { url: '/portal/messaging/c-1', conversation_id: 'c-1', sender_id: 'u-1' } }
    expect(notificationTarget(message)).toBe('/locataire/messages?conversation=c-1')
    expect(notificationTarget(message, 'artisan')).toBe('/artisan/messages?conversation=c-1')
    expect(notificationTarget({ metadata: { signalId: 's-1', unitId: 'u-1' } }, 'pro')).toBe('/pro/signalements/s-1')
    expect(notificationTarget({ metadata: { signalId: 's-1' } })).toBe('/locataire/signalements/s-1')
    expect(notificationTarget({ metadata: { amount: 5000, currency: 'XOF', msgKey: 'deposit_success', transactionId: 't-1' } })).toBe('/locataire/wallet')
    expect(notificationTarget({ metadata: { transactionId: 't-1' } }, 'artisan')).toBe('/artisan/facturation')
  })
})

describe('daysAgoLabel', () => {
  const now = new Date('2026-09-27T12:00:00Z')
  it('libellés relatifs', () => {
    expect(daysAgoLabel('2026-09-27T08:00:00Z', now)).toBe("aujourd'hui")
    expect(daysAgoLabel('2026-09-26T08:00:00Z', now)).toBe('hier')
    expect(daysAgoLabel('2026-09-20T08:00:00Z', now)).toBe('il y a 7 jours')
    expect(daysAgoLabel('2026-07-20T08:00:00Z', now)).toBe('il y a 2 mois')
  })
})

describe('answeredFromResponses — propositions lues dans l\'API (#34)', () => {
  it('regroupe par demande, sans doublon d\'unité, et garde la première conversation', () => {
    expect(answeredFromResponses([
      { housing_request_id: 'r1', unit_id: 'u1', conversation_id: 'c1' },
      { housing_request_id: 'r1', unit_id: 'u2', conversation_id: 'c1' },
      { housing_request_id: 'r1', unit_id: 'u1', conversation_id: 'c1' },
      { housing_request_id: 'r2', unit_id: 'u3', conversation_id: null }
    ])).toEqual({
      r1: { unitIds: ['u1', 'u2'], conversationId: 'c1' },
      r2: { unitIds: ['u3'], conversationId: null }
    })
  })
})

describe('filtres des demandes ouvertes (#35)', () => {
  const none: OpenRequestCriteria = { city: '', neighborhood: '', unitType: '', frequency: '', bedrooms: '', furnished: '', rent: '' }

  it('sans critère : aucun filtre envoyé, aucune explication', () => {
    expect(hasOpenRequestFilter(none)).toBe(false)
    expect(Object.values(openRequestFilters(none)).every(v => v === undefined)).toBe(true)
    expect(openRequestFilterHint(none)).toBeNull()
  })

  it('le prix proposé borne la fourchette des deux côtés ; chambres en nombre', () => {
    const f = openRequestFilters({ ...none, city: 'c1', rent: '85000', bedrooms: '2', furnished: 'meuble', unitType: 'ut-1' })
    expect(f).toMatchObject({ city_id: 'c1', min_budget: 85000, max_budget: 85000, min_bedrooms: 2, desired_furnished_level: 'meuble', unit_type_reference_id: 'ut-1' })
  })

  it('un prix vide ou nul n\'est pas envoyé', () => {
    expect(openRequestFilters({ ...none, rent: '0' }).min_budget).toBeUndefined()
    expect(openRequestFilters({ ...none, rent: 'abc' }).max_budget).toBeUndefined()
  })

  it('dit ce que les filtres stricts écartent et ce que les autres gardent', () => {
    expect(openRequestFilterHint({ ...none, city: 'c1', frequency: 'monthly' }))
      .toBe("Les demandes qui ne précisent pas la ville ou le choix entre séjour et location n'apparaissent pas avec ce filtre.")
    expect(openRequestFilterHint({ ...none, neighborhood: 'n1', city: 'c1' })).toContain('ne précisent pas le quartier')
    expect(openRequestFilterHint({ ...none, bedrooms: '2', rent: '50000' })).toBe('Une demande qui ne précise pas les chambres ou le budget reste affichée.')
  })
})

describe('titre, état et critères d\'une demande', () => {
  const place = { city: { id: 'c', name: 'Cotonou' }, neighborhood: { id: 'n', name: 'Fidjrossè' } }
  it('requestTitle : la formule et le lieu, sinon le repli', () => {
    expect(requestTitle({ ...place, desired_billing_frequency: 'monthly' }, 'Votre demande')).toBe('Location à Fidjrossè')
    expect(requestTitle({ ...place, desired_billing_frequency: 'daily' }, 'x', true)).toBe('Séjour à Fidjrossè, Cotonou')
    expect(requestTitle({ city: place.city }, 'x')).toBe('Logement à Cotonou')
    expect(requestTitle({ desired_billing_frequency: 'monthly' }, 'x', true)).toBe('Location')
    expect(requestTitle({}, 'Votre demande')).toBe('Votre demande')
  })
  it('requestState', () => {
    expect(requestState({ status: 'open', response_count: 0 }).text).toBe('Pas encore de proposition')
    expect(requestState({ status: 'open', response_count: 1 })).toEqual({ text: '1 proposition reçue', tone: 'ok' })
    expect(requestState({ status: 'open', response_count: 2 }).text).toBe('2 propositions reçues')
    expect(requestState({ status: 'closed', response_count: 2 }).text).toBe('Fermée')
  })
  it('requestCriteria : les critères absents sont dits, les facultatifs sont omis', () => {
    expect(requestCriteria({}).map(c => c.value)).toEqual(['Peu importe', 'Non précisé', 'Non précisé', 'Non précisé'])
    const full = requestCriteria({ ...place, move_in_date: '2027-01-01', min_bedrooms: 2 }, { unitType: 'Studio' })
    expect(full.find(c => c.label === 'Où')?.value).toBe('Fidjrossè, Cotonou')
    expect(full.find(c => c.label === 'Emménagement')?.value).toBe('1er janvier 2027')
    expect(full.find(c => c.label === 'Chambres')?.value).toBe('2 au moins')
    expect(full.find(c => c.label === 'Type de logement')?.value).toBe('Studio')
  })
})
