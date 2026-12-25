/**
 * API factice, 100 % locale, pour regarder les espaces connectés sans toucher à l'API de développement
 * partagée (aucun compte créé, aucune donnée écrite chez personne).
 *
 *   npm run mock:api                                    # écoute sur http://localhost:4010
 *   NUXT_API_BASE=http://localhost:4010/v1/api npm run dev
 *
 * Connexion : e-mail d'un compte de scripts/mock-api/accounts.json, puis le code à usage unique
 * indiqué dans ce même fichier (`otp_code`). Aucun mot de passe.
 *
 * Seule l'authentification est simulée (check-email, request-otp, verify-otp, refresh, logout, me, onboarding,
 * roles, switch-role), plus un compteur de messages non lus, une liste de notifications vide, et de quoi voir
 * le paiement direct : portefeuille, baux du locataire, passerelles, checkout, verify-return, pay-rent,
 * entry-payment (MTN/Moov confirmés au bout de 6 s, FedaPay quand sa page simulée est ouverte), et les
 * démarches du locataire de test (visites, candidatures, séjours, demande de logement), trois annonces
 * publiques (recherche, annonce, tarifs), les candidatures (envoi, puis côté propriétaire : retenir avec bail
 * brouillon, refuser avec message), les biens du propriétaire de test (grille
 * tarifaire modifiable, blocages de dates, liste d'attente), les favoris, le profil et les réglages de notification,
 * et le reste de l'espace pro et de l'espace artisan : équipe (invitation, lien public `/team/invitation/tok-…`,
 * acceptation), artisans (postes, candidatures, offres, paiement, fin, garantie, litige, avis, partenariats),
 * séjours et codes promo du propriétaire, mandats d'agent, signalements, historique et retraits du portefeuille,
 * états des lieux. Toute autre route répond 404 (le terminal l'indique) : les pages affichent alors leur état
 * d'erreur ou vide — c'est voulu, la maquette sert à voir la navigation et la mise en page.
 */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

const seed = JSON.parse(readFileSync(new URL('./accounts.json', import.meta.url), 'utf8'))
const PORT = Number(process.env.MOCK_API_PORT ?? 4010)
const BASE = '/v1/api'

const byEmail = email => seed.accounts.find(a => a.email === String(email ?? '').trim().toLowerCase())
const byId = id => seed.accounts.find(a => a.id === id)

/** Jeton factice : `mock.<id>.<rôle actif>` (accès) ou `mockr.<id>.<rôle actif>` (rafraîchissement). */
const tokens = (account, role) => ({ token: `mock.${account.id}.${role}`, refresh_token: `mockr.${account.id}.${role}` })
function fromBearer(req) {
  const m = /^Bearer (mock|mockr)\.([^.]+)\.(\w+)$/.exec(req.headers.authorization ?? '')
  const account = m && byId(m[2])
  return account ? { account, role: m[3] } : null
}
/* ---- Données simulées pour voir le paiement direct (loyer, caution et avance) ---- */
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
/* ---- « Mes démarches » du locataire de test : visites, candidatures, séjours, demande de logement ---- */
const TENANT_ID = '00000000-0000-4000-8000-000000000001'
const LANDLORD_ID = '00000000-0000-4000-8000-000000000002'
const at = (offset, hour = 10, minute = 0) => {
  const d = new Date(Date.now() + offset * 86400000)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}
const unitRef = (id, name, propertyId, propertyName, address, price) => ({ id, name, price: String(price), property_id: propertyId, property: { id: propertyId, name: propertyName, address } })
const UNITS = {
  studio: unitRef('unit-2', 'Studio B', 'prop-2', 'Résidence Soleil', 'Fidjrossè, Cotonou', 60000),
  deuxPieces: unitRef('unit-3', 'Appartement 2 pièces', 'prop-3', 'Résidence Lumière', 'Cadjèhoun, Cotonou', 85000),
  chambre: unitRef('unit-4', 'Chambre salon', 'prop-4', 'Villa Akpakpa', 'Akpakpa, Cotonou', 45000),
  villa: unitRef('unit-5', 'Villa 3 chambres', 'prop-5', 'Les Cocotiers', 'Abomey-Calavi', 150000)
}
const visitOf = (id, unit, status, when, created, confirmed = null) => ({
  id, unit_id: unit.id, status, requested_at: when, confirmed_at: confirmed, note: null, tenant_id: TENANT_ID,
  landlord_id: LANDLORD_ID, property_id: unit.property_id, cancelled_by: null, created_at: created, unit,
  tenant: { id: TENANT_ID, first_name: 'Awa', last_name: 'Locataire' }
})
const visits = [
  visitOf('visit-1', UNITS.studio, 'pending', at(3, 10), at(-1, 9)),
  visitOf('visit-2', UNITS.chambre, 'completed', at(-4, 15), at(-8, 9), at(-4, 15, 30)),
  visitOf('visit-3', UNITS.deuxPieces, 'completed', at(-10, 11), at(-14, 9)),
  // Autres candidats, vus par le propriétaire seulement : confirmée, passée à clôturer, refusée, close sans réponse.
  { ...visitOf('visit-4', UNITS.villa, 'confirmed', at(2, 9), at(-3, 9), at(2, 16, 30)), tenant_id: '00000000-0000-4000-8000-000000000010', tenant: { id: '00000000-0000-4000-8000-000000000010', first_name: 'Fifamè', last_name: 'Adjovi' } },
  { ...visitOf('visit-5', UNITS.deuxPieces, 'confirmed', at(-1, 10), at(-6, 9)), tenant_id: '00000000-0000-4000-8000-000000000009', tenant: { id: '00000000-0000-4000-8000-000000000009', first_name: 'Rachidatou', last_name: 'Bello' } },
  { ...visitOf('visit-6', UNITS.deuxPieces, 'pending', at(4, 11), at(-1, 12)), note: 'Bonjour, je suis disponible en fin de matinée.', tenant_id: '00000000-0000-4000-8000-000000000010', tenant: { id: '00000000-0000-4000-8000-000000000010', first_name: 'Fifamè', last_name: 'Adjovi' } },
  { ...visitOf('visit-7', UNITS.villa, 'expired', at(-12, 11), at(-15, 9)), tenant_id: '00000000-0000-4000-8000-000000000009', tenant: { id: '00000000-0000-4000-8000-000000000009', first_name: 'Rachidatou', last_name: 'Bello' } }
]
/* Candidats vus par le propriétaire : la locataire de test et deux candidats fictifs (sans compte). Coordonnées fictives. */
const candidate = (id, first, last, phone, score, badge) => ({ id, first_name: first, last_name: last, email: `${first.toLowerCase()}.${last.toLowerCase()}@exemple.bj`, phone_number: phone, avatar_url: null, is_verified: true, profile: { reputation_score: score, trust_badge: badge } })
const AWA = candidate(TENANT_ID, 'Awa', 'Locataire', '+229 01 00 00 00 01', 4.6, true)
const rentalRequests = [
  { id: 'request-1', unit_id: 'unit-3', tenant_id: TENANT_ID, status: 'pending', message: 'Je viendrai : en couple.\nMa situation : salarié(e).', desired_move_in_at: day(25), created_at: at(-6, 18), responded_at: null, conversation_id: null, unit: { ...UNITS.deuxPieces, caution_months: 2, avance_months: 1 }, tenant: AWA },
  { id: 'request-2', unit_id: 'unit-5', tenant_id: TENANT_ID, status: 'rejected', message: null, desired_move_in_at: null, created_at: at(-30, 12), responded_at: at(-27, 12), conversation_id: null, unit: UNITS.villa, tenant: AWA },
  { id: 'request-3', unit_id: 'unit-3', tenant_id: '00000000-0000-4000-8000-000000000009', status: 'pending', message: null, desired_move_in_at: day(40), created_at: at(-2, 9), responded_at: null, conversation_id: 'conv-rb', unit: { ...UNITS.deuxPieces, caution_months: 2, avance_months: 1 }, tenant: candidate('00000000-0000-4000-8000-000000000009', 'Rachidatou', 'Bello', '+229 01 00 00 00 09', 4.2, false) },
  { id: 'request-4', unit_id: 'unit-5', tenant_id: '00000000-0000-4000-8000-000000000010', status: 'pending', message: 'Je viendrai : seul(e).\nMa situation : fonctionnaire.', desired_move_in_at: day(-3), created_at: at(-9, 16), responded_at: null, conversation_id: 'conv-fa', unit: UNITS.villa, tenant: candidate('00000000-0000-4000-8000-000000000010', 'Fifamè', 'Adjovi', '+229 01 00 00 00 10', 3.9, false) }
]
const bookingOf = (id, unit, status, checkIn, checkOut, nights, total) => ({
  id, unit_id: unit.id, check_in: checkIn, check_out: checkOut, nights, total_price: String(total), status, expires_at: null,
  extended_from_booking_id: null, retained_amount: null, retention_released_at: null, landlord_id: LANDLORD_ID, currency: 'XOF', unit
})
const bookings = [
  bookingOf('booking-1', { id: 'unit-6', name: 'Chambre meublée — Haie Vive', property_id: 'prop-6' }, 'pending_payment', day(10), day(13), 3, 45000),
  bookingOf('booking-2', { id: 'unit-7', name: 'Studio vue mer — Fidjrossè', property_id: 'prop-7' }, 'confirmed', day(21), day(24), 3, 60000),
  bookingOf('booking-3', { id: 'unit-6', name: 'Chambre meublée — Haie Vive', property_id: 'prop-6' }, 'confirmed', day(-40), day(-37), 3, 45000)
]
/* Séjours reçus par le propriétaire : sur le studio (nuitées) et la villa, un à payer sous 15 min, un avec code promo, un passé, un annulé. */
const guest = (id, first, last) => ({ id, first_name: first, last_name: last, avatar_url: null })
const landlordBookingOf = (id, unitId, tenant, status, checkIn, checkOut, nights, total, extra = {}) => ({
  id, unit_id: unitId, tenant_id: tenant.id, tenant, check_in: checkIn, check_out: checkOut, nights, total_price: String(total), status, expires_at: null,
  extended_from_booking_id: null, discount_amount: null, reward_amount: null, retained_amount: null, retention_released_at: null, promo_code_id: null,
  unit: { id: unitId, name: unitId === 'unit-7' ? 'Studio vue mer' : 'Villa 3 chambres', property_id: unitId === 'unit-7' ? 'prop-7' : 'prop-5', requires_booking_inventory: false }, ...extra
})
const landlordBookings = [
  landlordBookingOf('lb-1', 'unit-5', guest('00000000-0000-4000-8000-000000000010', 'Fifamè', 'Adjovi'), 'pending_payment', day(5), day(7), 2, 90000, { expires_at: new Date(Date.now() + 12 * 60000).toISOString() }),
  landlordBookingOf('lb-2', 'unit-7', guest(TENANT_ID, 'Awa', 'Locataire'), 'confirmed', day(21), day(24), 3, 60000, { retained_amount: '6000' }),
  landlordBookingOf('lb-3', 'unit-7', guest('00000000-0000-4000-8000-000000000009', 'Rachidatou', 'Bello'), 'confirmed', day(40), day(45), 5, 90000, { discount_amount: '10000', promo_code_id: 'promo-1', retained_amount: '9000' }),
  landlordBookingOf('lb-4', 'unit-7', guest('user-g4', 'Mawulé', 'Kpadé'), 'confirmed', day(-15), day(-12), 3, 60000, { retained_amount: '6000', retention_released_at: at(-10, 9) }),
  landlordBookingOf('lb-5', 'unit-5', guest('user-g5', 'Ibrahim', 'Sanni'), 'cancelled', day(30), day(33), 3, 135000)
]
const promoOf = (id, code, scope, type, value, extra = {}) => ({
  id, unit_id: scope.unit ?? null, property_id: scope.property ?? null, landlord_id: scope.unit || scope.property ? null : LANDLORD_ID, created_by: LANDLORD_ID, code,
  referred_discount_type: type, referred_discount_value: String(value), referrer_reward_type: null, referrer_reward_value: null, owner_user_id: null,
  valid_from: day(-20), valid_until: day(60), max_uses: null, uses_count: 0, is_active: true, created_at: at(-20, 10), updated_at: at(-20, 10), constraints: null, ...extra
})
const promoCodes = [
  promoOf('promo-1', 'BIENVENUE10', {}, 'percentage', 10, { max_uses: 20, uses_count: 3, constraints: { newTenantsOnly: true } }),
  promoOf('promo-2', 'LONGSEJOUR', { unit: 'unit-7' }, 'fixed', 5000, { constraints: { minNights: 5 } }),
  promoOf('promo-3', 'TABASKI', {}, 'percentage', 15, { valid_from: day(-200), valid_until: day(-150), uses_count: 8, is_active: false })
]
const housingRequests = [
  { id: 'hreq-1', description: 'Je cherche un 2 pièces calme, proche de Fidjrossè.', status: 'open', response_count: 2, created_at: at(-12, 9), city_id: 'city-cotonou', city: { id: 'city-cotonou', name: 'Cotonou' }, neighborhood_id: 'n-fidjrosse', neighborhood: { id: 'n-fidjrosse', name: 'Fidjrossè' }, budget_min: null, budget_max: '90000', desired_billing_frequency: 'monthly' }
]

/* Demandes ouvertes (vitrine des propriétaires, #35) : critères variés pour essayer chaque filtre. Locataires fictifs. */
const openRequest = (id, name, daysAgo, o) => ({
  id, description: o.description, status: 'open', created_at: at(-daysAgo, 9), requester_display_name: name,
  city_id: o.city?.[0] ?? null, city: o.city ? { id: o.city[0], name: o.city[1] } : null,
  neighborhood_id: o.neighborhood?.[0] ?? null, neighborhood: o.neighborhood ? { id: o.neighborhood[0], name: o.neighborhood[1] } : null,
  budget_min: o.min != null ? String(o.min) : null, budget_max: o.max != null ? String(o.max) : null,
  min_bedrooms: o.bedrooms ?? null, unit_type_reference_id: o.unitType ?? null, desired_furnished_level: o.furnished ?? null,
  desired_billing_frequency: o.frequency ?? null, move_in_date: null
})
const OPEN_REQUESTS = [
  openRequest('hreq-open-1', 'Aline', 1, { description: 'Deux pièces calme pour un couple, près de Fidjrossè.', city: ['city-1', 'Cotonou'], neighborhood: ['city-1-n1', 'Fidjrossè'], min: 60000, max: 90000, bedrooms: 1, unitType: 'UNIT_TYPE-1', furnished: 'vide', frequency: 'monthly' }),
  openRequest('hreq-open-2', 'Rodrigue', 3, { description: 'Studio meublé pour une mission de deux semaines.', city: ['city-1', 'Cotonou'], max: 25000, unitType: 'UNIT_TYPE-2', furnished: 'meuble', frequency: 'daily' }),
  openRequest('hreq-open-3', 'Fatou', 6, { description: 'Maison 3 chambres avec cour pour une famille de cinq.', city: ['city-2', 'Abomey-Calavi'], neighborhood: ['city-2-n1', 'Godomey'], min: 120000, max: 180000, bedrooms: 3, frequency: 'monthly' }),
  openRequest('hreq-open-4', 'Sèna', 9, { description: "Chambre-salon pas trop chère, je commence un nouveau travail à Akpakpa.", city: ['city-1', 'Cotonou'], neighborhood: ['city-1-n2', 'Akpakpa'], max: 45000, unitType: 'UNIT_TYPE-3', frequency: 'monthly' }),
  openRequest('hreq-open-5', null, 14, { description: 'Je cherche un logement à Porto-Novo, peu importe le type.', city: ['city-3', 'Porto-Novo'] })
]
/* Propositions déjà envoyées par le propriétaire de test (#34) : la demande d'Aline porte le badge « Déjà proposé ». */
const housingResponses = [
  { id: 'hresp-1', housing_request_id: 'hreq-open-1', unit_id: 'unit-3', landlord_id: LANDLORD_ID, message: null, conversation_id: 'conv-hreq-open-1', created_at: at(-1, 11) }
]

const wallets = new Map(seed.accounts.map(a => [a.id, { ...(a.wallet ?? { total: 0, savings: 0 }) }]))
const leases = seed.accounts.flatMap(a => (a.leases ?? []).map((l, i) => ({
  id: `lease-${a.id.slice(-1)}-${i + 1}`,
  status: l.status,
  signed_rent: String(l.rent),
  deposit_amount: String(l.deposit ?? l.rent * 2),
  advance_target: String(l.advance ?? l.rent),
  prepaid_target: '0',
  start_date: day(-60),
  end_date: null,
  auto_debit_enabled: false,
  contract_type: 'standard',
  billing_frequency: 'monthly',
  notice_period: 3,
  renewal_intent: 'undecided',
  renewal_intent_date: null,
  planned_departure_date: null,
  signed_at_landlord: day(-2),
  signed_at_tenant: l.status === 'pending_signature' ? null : day(-1),
  entry_paid_at: l.status === 'active' ? day(-55) : null,
  tenant_id: a.id,
  tenant: { id: a.id, first_name: a.first_name, last_name: a.last_name },
  landlord_id: '00000000-0000-4000-8000-000000000002',
  landlord: { id: '00000000-0000-4000-8000-000000000002', first_name: 'Koffi', last_name: 'Proprietaire' },
  property: { id: 'prop-1', name: 'Résidence Étoile' },
  // Un logement par bail : deux baux du même compte ne doivent pas se confondre dans « Mes démarches ».
  unit: { id: i === 0 ? 'unit-1' : `unit-1-${i + 1}`, name: l.unit ?? 'Appartement F3' },
  invoices: l.status === 'active'
    ? [{ id: `inv-${a.id.slice(-1)}-0`, amount: `${l.rent}.00`, due_date: day(-33), status: 'paid', paid_at: at(-34, 9) }, { id: `inv-${a.id.slice(-1)}-1`, amount: `${l.rent}.00`, due_date: day(-3), status: 'pending' }, { id: `inv-${a.id.slice(-1)}-2`, amount: `${l.rent}.00`, due_date: day(27), status: 'pending' }]
    : []
})))
const GATEWAYS = [
  { id: 'gw-mtn', name: 'MTN Mobile Money', type: 'GSM_MTN', isActive: true, is_system: true, isTestMode: true, config: {}, createdAt: day(-90), updatedAt: day(-90) },
  { id: 'gw-moov', name: 'Moov Money', type: 'GSM_MOOV', isActive: true, is_system: true, isTestMode: true, config: {}, createdAt: day(-90), updatedAt: day(-90) },
  { id: 'gw-fedapay', name: 'FedaPay (carte ou Mobile Money)', type: 'FEDAPAY', isActive: true, is_system: true, isTestMode: true, config: {}, createdAt: day(-90), updatedAt: day(-90) }
]
/** Paiements en attente : confirmés au bout de quelques secondes (MTN), ou quand la page FedaPay simulée est ouverte. */
const payments = new Map()
let txSeq = 0
const walletOf = (id) => { if (!wallets.has(id)) wallets.set(id, { total: 0, savings: 0 }); return wallets.get(id) }
/* Historique du portefeuille et retraits : loyers et séjour reçus par le propriétaire, un retrait versé ; recharge et loyers côté locataire. */
const txOf = (id, amount, type, created, ref = null) => ({ id, amount: String(amount), type, status: 'completed', gateway_ref: ref, created_at: created })
const transactions = new Map([
  ['00000000-0000-4000-8000-000000000002', [
    txOf('tx-l1', 90000, 'rent', at(-9, 8)), txOf('tx-l2', 54000, 'short_stay_booking_payment', at(-12, 14)), txOf('tx-l3', -50000, 'withdrawal', at(-20, 10), 'MTN-58213'),
    txOf('tx-l4', 90000, 'rent', at(-39, 8)), txOf('tx-l5', -25000, 'artisan_intervention_payment', at(-70, 9)), txOf('tx-l6', 51000, 'short_stay_booking_payment', at(-41, 11))
  ]],
  ['00000000-0000-4000-8000-000000000003', [txOf('tx-a1', 36000, 'artisan_intervention_payment', at(-3, 16))]],
  ['00000000-0000-4000-8000-000000000001', [
    txOf('tx-t1', 30000, 'saving', at(-5, 19), 'MTN-77120'), txOf('tx-t2', -90000, 'rent', at(-35, 9), 'MTN-66001'), txOf('tx-t3', -270000, 'lease_entry_payment', at(-62, 10), 'MTN-51234')
  ]]
])
const transactionsOf = id => { if (!transactions.has(id)) transactions.set(id, []); return transactions.get(id) }
const withdrawals = new Map([['00000000-0000-4000-8000-000000000002', [{ id: 'wd-1', amount: '50000', method: 'MTN_MOMO', phone_number: '+2290197000002', status: 'processed', transaction_ref: 'MTN-58213', rejection_reason: null, created_at: at(-21, 16) }]]])
const withdrawalsOf = id => { if (!withdrawals.has(id)) withdrawals.set(id, []); return withdrawals.get(id) }
const walletBody = (id) => { const w = walletOf(id); return { id: `wallet-${id.slice(-1)}`, user_id: id, balance_total: String(w.total), balance_savings: String(w.savings), created_at: day(-90) } }

/* ---- Annonces publiques : trois logements, pour voir l'accueil, la recherche, l'annonce et « Vus récemment » ---- */
const PHOTO = n => `/images/hero/hero-${n}.jpg`
const mediaOf = (id, n) => ({ id: `m-${id}-${n}`, url: PHOTO(n), type: 'image', rank: n, is_primary: n === 1 })
const listingUnit = (id, propertyId, name, o) => ({
  id, property_id: propertyId, name, price: String(o.monthly ?? o.nightly), nightly_price: o.nightly ?? null, monthly_price: o.monthly ?? null,
  toilet_type: 'interne', water_source: 'soneb', meter_type: 'individuel', furnished_level: o.nightly ? 'meuble' : 'vide',
  min_duration_days: o.nightly ? 1 : null, max_duration_days: null, unit_status: 'available', available_from: null,
  surface_m2: o.surface, floor: 0, bedrooms_count: o.bedrooms, bathrooms_count: 1, description: { fr: o.description }, unit_media: [],
  frais_dossier: o.fees ? String(o.fees) : null, caution_months: o.caution ?? null, avance_months: o.advance ?? null
})
const listingOf = (id, name, city, neighborhood, photos, units) => ({
  id, owner_id: LANDLORD_ID, name, building_type: 'immeuble', address: null, neighborhood_id: neighborhood[0], city_id: city[0],
  gps_latitude: null, gps_longitude: null, description: { fr: `${name}, au calme, à ${neighborhood[1]}.` }, status: 'available', is_publicly_listed: true,
  characteristics: { is_fenced: true, has_guardian: true }, media: photos.map(n => mediaOf(id, n)), units,
  city: { id: city[0], name: city[1] }, neighborhood: { id: neighborhood[0], name: neighborhood[1] },
  owner: { id: LANDLORD_ID, first_name: 'Koffi', last_name: 'Proprietaire', avatar_url: null }
})
/** Biens créés par l'assistant pendant la session de la maquette (perdus au redémarrage). */
const DRAFTS = new Map()
let uploadCount = 0
const LISTINGS = [
  listingOf('prop-7', 'Résidence Océane', ['city-1', 'Cotonou'], ['city-1-n1', 'Fidjrossè'], [1, 2, 3], [listingUnit('unit-7', 'prop-7', 'Studio vue mer', { nightly: 20000, surface: 28, bedrooms: 0, description: 'Studio meublé à deux pas de la plage.' })]),
  listingOf('prop-3', 'Résidence Lumière', ['city-1', 'Cotonou'], ['city-1-n3', 'Cadjèhoun'], [2, 3, 1], [listingUnit('unit-3', 'prop-3', 'Appartement 2 pièces', { monthly: 85000, surface: 55, bedrooms: 1, caution: 2, advance: 1, description: 'Deux pièces lumineux, compteur individuel.' })]),
  listingOf('prop-5', 'Les Cocotiers', ['city-2', 'Abomey-Calavi'], ['city-2-n1', 'Godomey'], [3, 1, 2], [listingUnit('unit-5', 'prop-5', 'Villa 3 chambres', { monthly: 150000, nightly: 45000, surface: 140, bedrooms: 3, fees: 15000, description: 'Villa avec cour, à la nuit ou au mois.' })])
]
/** Bien des baux de test (« Appartement F3 ») : lisible par sa fiche, pour la photo de « Mes logements », mais absent de la recherche (logement occupé). */
const LEASED = [
  { ...listingOf('prop-1', 'Résidence Étoile', ['city-1', 'Cotonou'], ['city-1-n2', 'Haie Vive'], [3, 2], [{ ...listingUnit('unit-1', 'prop-1', 'Appartement F3', { monthly: 90000, surface: 70, bedrooms: 2, description: 'Trois pièces avec balcon.' }), unit_status: 'occupied' }]), status: 'occupied', agent_id: 'user-agent-1' }
]
const OWNED = [...LEASED, ...LISTINGS]
/* Équipe du propriétaire de test : un gestionnaire actif, une invitation en attente, un poste personnalisé. Personnes fictives. */
const TEAM_PERMISSIONS = [
  { key: 'team:properties:view', label: 'Voir les biens', category: 'Biens' },
  { key: 'team:properties:edit', label: 'Modifier les biens', category: 'Biens' },
  { key: 'team:units:create', label: 'Ajouter des logements', category: 'Biens' },
  { key: 'team:units:edit', label: 'Modifier les logements', category: 'Biens' },
  { key: 'team:leases:create', label: 'Créer des baux', category: 'Baux' },
  { key: 'team:leases:sign', label: 'Signer les baux', category: 'Baux' },
  { key: 'team:requests:handle', label: 'Répondre aux demandes', category: 'Locataires' },
  { key: 'team:bookings:cancel', label: 'Annuler un séjour', category: 'Locataires' },
  { key: 'team:payments:view', label: 'Voir les paiements', category: 'Argent' },
  { key: 'team:messaging:reply', label: 'Utiliser la messagerie', category: 'Locataires' }
]
const TEAM_REGISTRY = {
  permissions: TEAM_PERMISSIONS,
  presets: { gestionnaire: { label: 'Gestionnaire', permissions: TEAM_PERMISSIONS.map(p => p.key) }, observateur: { label: 'Observateur', permissions: ['team:properties:view'] } }
}
const MY_TEAM = {
  team: { id: 'team-1', name: 'Gestion Koffi', owner_id: LANDLORD_ID, created_at: day(-120) },
  members: [{ id: 'member-1', user_id: 'user-m1', first_name: 'Sèna', last_name: 'Dossou', email: 'sena.dossou@exemple.bj', avatar_url: null, role_preset: 'gestionnaire', custom_preset_name: null, permissions: TEAM_PERMISSIONS.map(p => p.key), status: 'active', joined_at: day(-40), properties: [{ id: 'prop-1', name: 'Résidence Étoile' }, { id: 'prop-3', name: 'Résidence Lumière' }] }],
  invitations: [{ id: 'invite-1', email: 'nouvel.assistant@exemple.bj', role_preset: 'observateur', custom_preset_name: null, permissions: ['team:properties:view'], property_ids: ['prop-5'], status: 'pending', expires_at: day(5) }]
}
const ROLE_PRESETS = [{ id: 'preset-1', name: 'Comptable', permissions: ['team:properties:view'] }]
const unitById = id => OWNED.flatMap(p => p.units).find(u => u.id === id)
/* États des lieux créés pendant la session (aucun au départ). */
const inventories = []
/* Signalements : deux du locataire de test sur le F3 (une fuite urgente à prendre en charge, une prise en examen avec un artisan), un résolu. */
const signalOf = (id, type, priority, status, title, description, created, extra = {}) => ({
  id, author_id: TENANT_ID, landlord_id: LANDLORD_ID, unit_id: 'unit-1', property_id: 'prop-1', lease_id: 'lease-1-1', signal_type: type, priority, title, description,
  attachment_count: 0, visibility: 'private', status, resolved_by: null, resolved_at: null, resolution_notes: null, assigned_to: null, created_at: created, updated_at: created,
  unit: { id: 'unit-1', name: 'Appartement F3' }, property: { id: 'prop-1', name: 'Résidence Étoile' },
  author: { id: TENANT_ID, first_name: 'Awa', last_name: 'Locataire', email: 'locataire.test@ekaaro.test' }, ...extra
})
const signals = [
  signalOf('signal-1', 'maintenance_plomberie', 'urgent', 'open', "Fuite sous l'évier", "L'eau coule sous l'évier de la cuisine dès qu'on ouvre le robinet. J'ai mis une bassine.", at(-1, 7), { attachment_count: 2 }),
  signalOf('signal-2', 'maintenance_electricite', 'medium', 'in_review', 'Prise de la chambre qui ne marche plus', 'La prise à côté du lit ne donne plus de courant depuis hier soir.', at(-4, 20), { assigned_to: 'Rodrigue Hounsa' }),
  signalOf('signal-3', 'maintenance_serrurerie', 'low', 'resolved', 'Serrure de la porte difficile', 'La clé tourne mal dans la serrure de la porte d\'entrée.', at(-30, 9), { resolved_by: LANDLORD_ID, resolved_at: at(-26, 15), resolution_notes: 'Serrure graissée et cylindre resserré.' })
]
/* Mandats d'agent : un agent actif (gère la Résidence Étoile), une demande en attente de réponse, un mandat terminé. */
const mandateOf = (id, agent, status, created) => ({ id, agent_id: agent.id, mandator_type: 'landlord', landlord_id: LANDLORD_ID, agency_id: null, status, created_at: created, updated_at: created, agent, landlord: KOFFI_REF })
const KOFFI_REF = { id: LANDLORD_ID, first_name: 'Koffi', last_name: 'Proprietaire', avatar_url: null }
const mandates = [
  mandateOf('mandate-1', { id: 'user-agent-1', first_name: 'Hervé', last_name: 'Gbaguidi', avatar_url: null, email: 'herve.gbaguidi@exemple.bj', phone_number: '+229 01 97 00 00 11' }, 'active', at(-90, 10)),
  mandateOf('mandate-2', { id: 'user-agent-2', first_name: null, last_name: null, avatar_url: null, email: 'agent.cotonou@exemple.bj', phone_number: null }, 'pending', at(-2, 17)),
  mandateOf('mandate-3', { id: 'user-agent-3', first_name: 'Clarisse', last_name: 'Houngbo', avatar_url: null, email: 'clarisse.houngbo@exemple.bj', phone_number: null }, 'revoked', at(-200, 9))
]
/* Artisans : le compte artisan de test (plombier, non vérifié) et trois confrères, les cinq interventions du propriétaire
   à des étapes différentes, un poste public d'un autre propriétaire, et les partenariats. */
const ARTISAN_ID = '00000000-0000-4000-8000-000000000003'
const TRADE = { plomberie: 'ARTISAN_TRADE-1', electricite: 'ARTISAN_TRADE-2', peinture: 'ARTISAN_TRADE-3' }
const artisanOf = (id, first, last, trade, score, reviews, badge, years, bio) => ({ id: `ap-${id}`, user_id: id, trade_reference_id: trade, first_name: first, last_name: last, avatar_url: null, bio, years_experience: years, reputation_score: score, review_count: reviews, trust_badge: badge, is_visible: true, portfolio: [] })
const ARTISANS = [
  artisanOf(ARTISAN_ID, 'Sèna', 'Artisan', TRADE.plomberie, 4.7, 3, false, 8, 'Plombier à Cotonou : fuites, chauffe-eau, sanitaires.'),
  artisanOf('user-art-2', 'Rodrigue', 'Hounsa', TRADE.electricite, 4.8, 23, true, 12, 'Électricien agréé, installations et dépannages.'),
  artisanOf('user-art-3', 'Mariam', 'Sanni', TRADE.peinture, 4.3, 7, false, 5, 'Peinture intérieure et extérieure.'),
  artisanOf('user-art-4', 'Brice', 'Agossou', TRADE.plomberie, null, 0, false, 2, null)
]
const partyOf = id => { const a = ARTISANS.find(x => x.user_id === id); return a ? { id, first_name: a.first_name, last_name: a.last_name, avatar_url: null } : null }
const KOFFI = { id: LANDLORD_ID, first_name: 'Koffi', last_name: 'Proprietaire', avatar_url: null }
const reqUnit = id => { const u = unitById(id); return { id, name: u.name, address: OWNED.find(p => p.units.includes(u))?.neighborhood?.name ?? null } }
const artisanRequest = (id, trade, unitId, target, status, description, extra = {}) => ({
  id, requester_id: LANDLORD_ID, requester_role: 'landlord', requester: KOFFI, target_artisan_id: target, target_artisan: target ? partyOf(target) : undefined,
  trade_reference_id: trade, unit_id: unitId, property_id: unitById(unitId)?.property_id, unit: reqUnit(unitId), status, description,
  public_posting_id: null, restricted_to_partners: false, agreed_offer_id: null, paid_at: null, retained_amount: null, completed_at: null,
  warranty_expires_at: null, disputed_at: null, dispute_reason: null, closed_at: null, signal: null, created_at: at(-2, 9), ...extra
})
const offerOf = (id, requestId, by, price, warranty, retention, status, created) => ({ id, artisan_request_id: requestId, proposed_by: by, price: String(price), warranty_days: warranty, retention_percentage: retention, status, created_at: created })
const artisanRequests = [
  artisanRequest('ar-1', TRADE.plomberie, 'unit-1', null, 'open', "Fuite sous l'évier de la cuisine : l'eau coule dès qu'on ouvre le robinet.", { created_at: at(-2, 9) }),
  artisanRequest('ar-1a', TRADE.plomberie, 'unit-1', ARTISAN_ID, 'open', "Fuite sous l'évier de la cuisine : l'eau coule dès qu'on ouvre le robinet.", { public_posting_id: 'ar-1', created_at: at(-1, 15) }),
  artisanRequest('ar-2', TRADE.electricite, 'unit-3', 'user-art-2', 'agreed', 'Le disjoncteur saute quand on allume le climatiseur du salon.', { agreed_offer_id: 'offer-2', created_at: at(-5, 11) }),
  artisanRequest('ar-3', TRADE.plomberie, 'unit-5', ARTISAN_ID, 'in_progress', 'Remplacer le chauffe-eau de la salle de bain principale.', { agreed_offer_id: 'offer-3', paid_at: at(-3, 16), retained_amount: '4000', created_at: at(-9, 10) }),
  artisanRequest('ar-4', TRADE.peinture, 'unit-1', 'user-art-3', 'completed', 'Repeindre le séjour et le couloir avant le prochain locataire.', { agreed_offer_id: 'offer-4', paid_at: at(-20, 9), retained_amount: '9000', completed_at: at(-10, 17), warranty_expires_at: day(20), created_at: at(-25, 9) }),
  artisanRequest('ar-5', TRADE.electricite, 'unit-1', 'user-art-2', 'closed', 'Installer deux prises dans la chambre.', { agreed_offer_id: 'offer-5', paid_at: at(-70, 9), retained_amount: '0', completed_at: at(-65, 12), warranty_expires_at: day(-35), closed_at: at(-35, 0), created_at: at(-75, 9) }),
  { ...artisanRequest('ar-6', TRADE.plomberie, 'unit-5', null, 'open', 'Robinet de douche qui goutte, joint à changer.', { created_at: at(-1, 8) }), requester_id: 'user-land-2', requester: { id: 'user-land-2', first_name: 'Gisèle', last_name: 'Ahouandjinou', avatar_url: null }, unit: { id: 'unit-g1', name: 'Studio Godomey', address: 'Godomey' }, unit_id: 'unit-g1', property_id: 'prop-g1' }
]
const artisanOffers = [
  offerOf('offer-1', 'ar-1a', ARTISAN_ID, 35000, 30, 10, 'pending', at(-1, 15)),
  offerOf('offer-2', 'ar-2', 'user-art-2', 45000, 60, 15, 'accepted', at(-4, 10)),
  offerOf('offer-3', 'ar-3', ARTISAN_ID, 40000, 30, 10, 'accepted', at(-8, 12)),
  offerOf('offer-4', 'ar-4', 'user-art-3', 60000, 30, 15, 'accepted', at(-23, 12)),
  offerOf('offer-5', 'ar-5', 'user-art-2', 25000, 30, 0, 'accepted', at(-73, 12))
]
const GISELE = { id: 'user-land-2', first_name: 'Gisèle', last_name: 'Ahouandjinou', avatar_url: null }
const reviewOf = (id, rating, comment, created, reviewer = GISELE) => ({ id, artisan_request_id: `ar-old-${id}`, reviewer_id: reviewer.id, artisan_id: ARTISAN_ID, rating, comment, created_at: created, reviewer })
const artisanReviews = [
  reviewOf('review-1', 5, "Travail propre, arrivé à l'heure.", at(-50, 10)),
  reviewOf('review-2', 5, 'Fuite réparée en une heure, je recommande.', at(-80, 18), KOFFI),
  reviewOf('review-3', 4, null, at(-120, 9), { id: 'user-g4', first_name: 'Mawulé', last_name: 'Kpadé', avatar_url: null })
]
const partnershipOf = (id, artisanId, status, created) => ({ id, manager_id: LANDLORD_ID, manager_role: 'landlord', artisan_id: artisanId, status, manager: KOFFI, artisan: { ...partyOf(artisanId), trade_reference_id: ARTISANS.find(a => a.user_id === artisanId)?.trade_reference_id }, created_at: created })
const partnerships = [partnershipOf('partner-1', 'user-art-2', 'active', at(-60, 10)), partnershipOf('partner-2', ARTISAN_ID, 'pending', at(-1, 18))]
/* Grille tarifaire de chaque logement : modifiable depuis « Tarifs et disponibilité » le temps que le serveur tourne. */
const pricingStore = new Map()
const pricingOf = u => {
  if (!pricingStore.has(u.id)) pricingStore.set(u.id, [
    ...(u.nightly_price ? [{ id: `pr-${u.id}-d`, unit_id: u.id, billing_frequency: 'daily', price: String(u.nightly_price), is_available: true, min_periods: 1 }] : []),
    ...(u.monthly_price ? [{ id: `pr-${u.id}-m`, unit_id: u.id, billing_frequency: 'monthly', price: String(u.monthly_price), is_available: true, min_periods: 1 }] : [])
  ])
  return pricingStore.get(u.id)
}
/* Calendrier : le bail du F3, le séjour confirmé du locataire de test, et les blocages manuels du propriétaire. */
const manualBlocks = new Map()
const availabilityOf = u => [
  ...(u.id === 'unit-1' ? [{ start_date: day(-60), end_date: null, blocked_by: 'lease' }] : []),
  ...(u.id === 'unit-7' ? [{ start_date: day(21), end_date: day(24), blocked_by: 'short_stay_booking' }] : []),
  ...(manualBlocks.get(u.id) ?? []).map(b => ({ start_date: b.start_date, end_date: b.end_date, blocked_by: 'manual' }))
]
/* Liste d'attente vue par le propriétaire : deux inscrits sur le F3 loué, le locataire de test (prévenu) sur le studio. */
const landlordWaitlists = new Map([
  ['unit-1', [
    { id: 'lw-1', unit_id: 'unit-1', message: 'Je cherche pour janvier.', notified_at: null, created_at: at(-9, 14), tenant: { id: '00000000-0000-4000-8000-000000000004', first_name: 'Yao', last_name: 'Nouveau' } },
    { id: 'lw-2', unit_id: 'unit-1', message: '', notified_at: null, created_at: at(-3, 11), tenant: { id: '00000000-0000-4000-8000-000000000009', first_name: 'Rachidatou', last_name: 'Bello' } }
  ]],
  ['unit-7', [{ id: 'wait-1', unit_id: 'unit-7', message: '', notified_at: at(-1, 8), created_at: at(-12, 10), tenant: { id: TENANT_ID, first_name: 'Awa', last_name: 'Locataire' } }]]
])

/* ---- Profil et réglages, modifiables le temps que le serveur tourne ---- */
const MASK = '********'
const profiles = new Map(seed.accounts.map(a => [a.id, {
  id: `profile-${a.id.slice(-1)}`, user_id: a.id,
  full_name_masked: a.id === TENANT_ID ? MASK : null, id_card_masked: a.is_verified ? MASK : null, profession_masked: null,
  company_masked: null, ifu_masked: null, rccm_masked: null, emergency_contact_masked: null,
  preferred_zone: null, preferred_zones: a.id === TENANT_ID ? ['Fidjrossè', 'Cadjèhoun'] : null,
  budget_min: null, budget_max: a.id === TENANT_ID ? '90000' : null,
  kyc_status: a.is_verified ? 'approved' : 'pending', agency_company_name: null, agency_ifu_masked: null, agency_rccm_masked: null,
  public_bio: null, landlord_kyb_status: null, agency_kyb_status: null
}]))
const notifPrefs = new Map(seed.accounts.map(a => [a.id, { email: true, sms: false, push: true }]))
/* Favoris (F3) : le locataire de test en a deux au démarrage. */
const favorites = new Map(seed.accounts.map(a => [a.id, a.id === TENANT_ID ? [{ id: 'prop-3', at: at(-5) }, { id: 'prop-5', at: at(-1) }] : []]))

const userOf = (a, role) => ({
  id: a.id,
  email: a.email,
  first_name: a.first_name,
  last_name: a.last_name,
  avatar_url: null,
  role,
  status: 'active',
  is_profile_complete: a.profile_complete !== false,
  is_verified: a.is_verified,
  has_password: !!a.has_password,
  has_id_card: a.is_verified,
  active_team_id: null,
  preferred_lang: 'fr'
})

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
  res.end(JSON.stringify(body))
}
const readBody = req => new Promise(resolve => {
  let raw = ''
  req.on('data', c => { raw += c })
  req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}) } catch { resolve({}) } })
})

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const path = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : url.pathname
  const body = req.method === 'GET' ? {} : await readBody(req)
  const session = fromBearer(req)
  console.log(req.method, path)

  if (req.method === 'GET' && path === '/auth/check-email') {
    return send(res, 200, { exists: !!byEmail(url.searchParams.get('email')), has_password: false })
  }
  if (req.method === 'POST' && path === '/auth/request-otp') {
    return send(res, 200, { success: true, available_channels: ['email'], sent_channels: ['email'], whatsapp_link: null })
  }
  if (req.method === 'POST' && path === '/auth/verify-otp') {
    const account = byEmail(body.email)
    if (!account) return send(res, 404, { message: 'Compte inconnu : seuls les comptes de accounts.json existent.' })
    if (body.code !== seed.otp_code) return send(res, 400, { message: 'Code invalide.' })
    return send(res, 200, { ...tokens(account, account.active_role), user: userOf(account, account.active_role), is_new_user: false })
  }
  if (req.method === 'POST' && path === '/auth/refresh') {
    const m = /^mockr\.([^.]+)\.(\w+)$/.exec(body.refresh_token ?? '')
    const account = m && byId(m[1])
    return account ? send(res, 200, tokens(account, m[2])) : send(res, 401, { message: 'Jeton invalide.' })
  }
  if (req.method === 'POST' && path === '/auth/logout') return send(res, 200, { success: true })

  if (req.method === 'GET' && path === '/fedapay-sandbox') {
    const p = payments.get(url.searchParams.get('tx'))
    if (p) p.paid = true
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    return res.end(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;padding:40px;text-align:center"><h1>Paiement simulé</h1><p>${p ? `${p.amount} FCFA payés (bac à sable local).` : 'Transaction inconnue.'}</p><p>Vous pouvez fermer cet onglet et revenir sur Ekaaro.</p></body>`)
  }
  /* Référentiels publics : de quoi afficher le formulaire « Ajouter un bien ». */
  const REF = {
    PROPERTY_TYPE: [['villa', 'Villa'], ['immeuble', 'Immeuble'], ['maison_basse', 'Maison basse'], ['cour_commune', 'Cour commune']],
    UNIT_TYPE: [['appartement', 'Appartement'], ['studio', 'Studio'], ['chambre_salon', 'Chambre-salon'], ['entree_couchee', 'Entrée-couchée']],
    WATER_SOURCE: [['soneb', 'SONEB'], ['forage', 'Forage'], ['puits', 'Puits']],
    METER_TYPE: [['individuel', 'Compteur individuel'], ['commun', 'Compteur commun'], ['prepaye', 'Carte prépayée']],
    FURNISHED_LEVEL: [['vide', 'Vide'], ['semi', 'Semi-meublé'], ['meuble', 'Meublé']],
    FEATURE: [['clim', 'Climatisation'], ['parking', 'Parking'], ['gardien', 'Gardien'], ['carrelage', 'Carrelage']],
    ARTISAN_TRADE: [['plomberie', 'Plomberie'], ['electricite', 'Électricité'], ['peinture', 'Peinture'], ['maconnerie', 'Maçonnerie'], ['menuiserie', 'Menuiserie']]
  }
  if (req.method === 'GET' && path === '/ref') {
    const type = url.searchParams.get('type')
    return send(res, 200, (REF[type] ?? []).map(([code, fr], i) => ({ id: `${type}-${i + 1}`, type, code, labels: { fr }, description: null, metadata: null })))
  }
  if (req.method === 'GET' && path === '/location/cities') {
    return send(res, 200, [['city-1', 'Cotonou'], ['city-2', 'Abomey-Calavi'], ['city-3', 'Porto-Novo']].map(([id, name]) => ({ id, name, country_id: 'bj' })))
  }
  if (req.method === 'GET' && path === '/location/neighborhoods') {
    const names = { 'city-1': ['Fidjrossè', 'Akpakpa', 'Cadjèhoun'], 'city-2': ['Godomey', 'Togba'], 'city-3': ['Ouando', 'Tokpota'] }[url.searchParams.get('city_id')] ?? []
    return send(res, 200, names.map((name, i) => ({ id: `${url.searchParams.get('city_id')}-n${i + 1}`, name, city_id: url.searchParams.get('city_id') })))
  }
  if (req.method === 'GET' && path === '/property/search') {
    const sp = url.searchParams
    const city = (sp.get('city') ?? '').toLowerCase()
    const q = (sp.get('q') ?? '').toLowerCase()
    // #13 : `rental_mode` ne garde que les unités qui ont un prix dans ce mode ; le budget et le tri par prix portent alors sur ce prix.
    const mode = sp.get('rental_mode')
    const priceOf = u => (mode === 'nightly' ? u.nightly_price : mode === 'monthly' ? u.monthly_price : Number(u.price))
    const maxPrice = Number(sp.get('max_price')) || null
    const found = LISTINGS
      .filter(p => (!city || p.city.name.toLowerCase() === city) && (!q || `${p.name} ${p.units.map(u => u.name).join(' ')}`.toLowerCase().includes(q)))
      .map(p => ({ ...p, units: p.units.filter(u => priceOf(u) != null && (maxPrice === null || priceOf(u) <= maxPrice)) }))
      .filter(p => p.units.length)
    const sort = sp.get('sort')
    if (sort === 'price_asc' || sort === 'price_desc') {
      const low = p => Math.min(...p.units.map(priceOf))
      found.sort((a, b) => (sort === 'price_asc' ? low(a) - low(b) : low(b) - low(a)))
    }
    const limit = Number(sp.get('limit') ?? 20)
    const page = Number(sp.get('page') ?? 1)
    return send(res, 200, { data: found.slice((page - 1) * limit, page * limit), total: found.length, page, limit, totalPages: Math.max(1, Math.ceil(found.length / limit)) })
  }
  const propMatch = /^\/property\/([^/]+)$/.exec(path)
  const shown = propMatch && ([...LISTINGS, ...LEASED].find(p => p.id === propMatch[1]) ?? DRAFTS.get(propMatch[1]))
  if (req.method === 'GET' && shown) return send(res, 200, shown)
  if (req.method === 'PATCH' && shown && DRAFTS.has(shown.id) && session?.account.id === shown.owner_id) {
    const { images, ...rest } = body
    Object.assign(shown, rest)
    // Comme l'API : les lignes média sont recréées (nouveaux id).
    if (Array.isArray(images)) shown.media = images.map((m, i) => ({ id: `m-${shown.id}-${i + 1}-${Date.now()}`, url: m.url, type: 'image', rank: m.rank, is_primary: !!m.is_primary }))
    return send(res, 200, shown)
  }
  if (req.method === 'PATCH' && shown && session?.account.id === LANDLORD_ID) {
    if ('agent_id' in body) shown.agent_id = body.agent_id
    console.log('  → bien modifié :', shown.name, JSON.stringify(body))
    return send(res, 200, shown)
  }
  const unitMatch = /^\/units\/([^/]+)\/(pricing|availability|quote)$/.exec(path)
  if (req.method === 'GET' && unitMatch && unitById(unitMatch[1])) {
    const u = unitById(unitMatch[1])
    if (unitMatch[2] === 'pricing') return send(res, 200, pricingOf(u))
    if (unitMatch[2] === 'availability') return send(res, 200, availabilityOf(u))
    const nights = Math.max(0, Math.round((new Date(url.searchParams.get('check_out')) - new Date(url.searchParams.get('check_in'))) / 86400000))
    return send(res, 200, { nights, total: nights * (u.nightly_price ?? 0), saving: 0, lines: [] })
  }
  if (req.method === 'GET' && path === `/public/owners/${LANDLORD_ID}`) {
    return send(res, 200, { profile: { id: LANDLORD_ID, display_name: 'Koffi Proprietaire', avatar_url: null, bio: null, is_verified: true, role: 'landlord', member_since: day(-400), kyb_status: null }, properties: { data: LISTINGS, total: LISTINGS.length, page: 1, limit: 20, totalPages: 1 } })
  }
  if (req.method === 'GET' && /^\/properties\/[^/]+\/pois$/.test(path)) return send(res, 200, [])
  if (req.method === 'GET' && /^\/reviews\/property\/[^/]+\/stats$/.test(path)) return send(res, 200, { average: 0, count: 0, distribution: {} })
  if (req.method === 'GET' && /^\/reviews\/property\/[^/]+$/.test(path)) return send(res, 200, [])
  /* Équipe : registre public des permissions (clés au format de l'API, `team:<domaine>:<action>`). */
  if (req.method === 'GET' && path === '/team/permissions') return send(res, 200, TEAM_REGISTRY)
  /* Lien d'invitation (`/invite/:token`) : lecture publique, jeton `tok-<id d'invitation>` (celui que renvoie POST /team/invite). */
  const invitationToken = /^\/team\/invitation\/tok-([^/]+)(\/accept)?$/.exec(path)
  const invitationOf = id => MY_TEAM.invitations.find(i => i.id === id)
  if (req.method === 'GET' && invitationToken && !invitationToken[2]) {
    const inv = invitationOf(invitationToken[1])
    if (!inv) return send(res, 404, { message: 'Invitation introuvable.' })
    return send(res, 200, { id: inv.id, email: inv.email, role_preset: inv.role_preset, team_name: MY_TEAM.team.name, owner_name: 'Koffi Proprietaire', status: inv.status, expires_at: inv.expires_at })
  }
  if (!session) return send(res, 401, { message: 'Non authentifié.' })
  const { account, role } = session
  if (req.method === 'POST' && invitationToken && invitationToken[2]) {
    const inv = invitationOf(invitationToken[1])
    if (!inv || inv.status !== 'pending') return send(res, 404, { message: 'Invitation introuvable.' })
    if (inv.email.toLowerCase() !== account.email.toLowerCase()) return send(res, 403, { message: "Cette invitation est adressée à une autre adresse e-mail." })
    MY_TEAM.invitations = MY_TEAM.invitations.filter(i => i.id !== inv.id)
    MY_TEAM.members.push({ id: `member-${Date.now()}`, user_id: account.id, first_name: account.first_name ?? null, last_name: account.last_name ?? null, email: account.email, avatar_url: null, role_preset: inv.role_preset, custom_preset_name: inv.custom_preset_name, permissions: inv.permissions, status: 'active', joined_at: new Date().toISOString(), properties: OWNED.filter(p => inv.property_ids.includes(p.id)).map(p => ({ id: p.id, name: p.name })) })
    console.log('  → invitation acceptée :', account.email)
    return send(res, 200, { message: 'Invitation acceptée.' })
  }

  if (path === '/auth/me') return send(res, 200, userOf(account, role))
  if (path === '/auth/roles') return send(res, 200, { roles: account.roles, active_role: role })
  /* Ajout d'un rôle (idempotent, comme l'API) : « Publier mon bien » depuis un compte locataire. */
  if (req.method === 'POST' && path === '/user/roles') {
    if (!['tenant', 'landlord', 'agent', 'artisan'].includes(body.role)) return send(res, 400, { message: 'Données invalides' })
    if (!account.roles.includes(body.role)) account.roles.push(body.role)
    console.log('  → rôle ajouté :', account.email, body.role)
    return send(res, 201, { roles: account.roles, active_role: role })
  }
  if (req.method === 'POST' && path === '/auth/switch-role') {
    if (!account.roles.includes(body.role)) return send(res, 403, { message: 'Rôle non attribué à ce compte.' })
    return send(res, 200, { ...tokens(account, body.role), active_role: body.role })
  }
  if (req.method === 'POST' && path === '/onboarding/draft') {
    Object.assign(account, { first_name: body.first_name ?? account.first_name, last_name: body.last_name ?? account.last_name })
    return send(res, 200, body)
  }
  if (req.method === 'POST' && path === '/onboarding/finalize') {
    account.profile_complete = true
    return send(res, 200, { success: true })
  }
  if (req.method === 'GET' && path === '/wallet/me') return send(res, 200, walletBody(account.id))
  if (req.method === 'GET' && path === '/wallet/transactions') {
    const list = [...transactionsOf(account.id)].sort((x, y) => y.created_at.localeCompare(x.created_at))
    const page = Number(url.searchParams.get('page') ?? 1), limit = Number(url.searchParams.get('limit') ?? 20)
    return send(res, 200, { data: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit })
  }
  if (req.method === 'GET' && path === '/wallet/withdrawals/my') return send(res, 200, [...withdrawalsOf(account.id)].reverse())
  if (req.method === 'POST' && path === '/wallet/withdraw') {
    const w = walletOf(account.id)
    if (withdrawalsOf(account.id).some(x => x.status === 'pending')) return send(res, 400, { message: 'Une demande de retrait est déjà en attente.' })
    if (Number(body.amount) > w.total) return send(res, 400, { message: 'Solde insuffisant.' })
    const created = { id: `wd-${Date.now()}`, amount: String(body.amount), method: body.method, phone_number: body.phone_number, status: 'pending', transaction_ref: null, rejection_reason: null, created_at: new Date().toISOString() }
    withdrawalsOf(account.id).push(created)
    w.total -= Number(body.amount); w.savings = Math.min(w.savings, w.total)
    console.log('  → demande de retrait :', body.amount, body.method)
    return send(res, 201, created)
  }
  const cancelWithdrawal = path.match(/^\/wallet\/withdrawals\/([^/]+)\/cancel$/)
  if (cancelWithdrawal && req.method === 'PATCH') {
    const wd = withdrawalsOf(account.id).find(x => x.id === cancelWithdrawal[1])
    if (!wd) return send(res, 404, { message: 'Demande introuvable.' })
    if (wd.status === 'pending') walletOf(account.id).total += Number(wd.amount)
    wd.status = 'cancelled'
    return send(res, 200, wd)
  }
  if (req.method === 'GET' && path === '/leases/my') return send(res, 200, leases.filter(l => l.tenant_id === account.id || l.landlord_id === account.id))
  /* Export comptable (`GET /pdf/accounting`) : échéances du mois des baux du propriétaire connecté — aperçu, CSV, journal
     SYSCOHADA (vente 411 / produit à l'échéance, encaissement 521 / 411 au paiement). Le PDF échoue exprès : repli sur l'aperçu. */
  if (req.method === 'GET' && path === '/pdf/accounting') {
    const month = url.searchParams.get('month') ?? ''
    const fmt = url.searchParams.get('format') ?? 'pdf'
    if (!/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { message: 'Mois invalide (format AAAA-MM).' })
    if (fmt === 'pdf') return send(res, 202, { pdf_job_id: `job-accounting-${month}` })
    const rows = leases.filter(l => l.landlord_id === account.id).flatMap(l => (l.invoices ?? []).filter(i => i.due_date.startsWith(month)).map(i => ({ l, i })))
    const paid = rows.filter(r => r.i.status === 'paid')
    const unpaid = rows.filter(r => r.i.status !== 'paid')
    const sum = list => list.reduce((t, r) => t + Number(r.i.amount), 0)
    const rate = rows.length ? Math.round((sum(paid) / sum(rows)) * 100) : 0
    const tenant = r => `${r.l.tenant.first_name} ${r.l.tenant.last_name}`
    const raw = (type, text) => { res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'access-control-allow-origin': '*' }); res.end(text) }
    if (fmt === 'csv') {
      const line = r => [r.l.unit.name, r.l.property.name, tenant(r), r.i.due_date, r.i.paid_at?.slice(0, 10) ?? '', Number(r.i.amount)].join(',')
      return raw('text/csv', [`Rapport comptable,${month}`, '', 'FACTURES PAYÉES', 'Logement,Bien,Locataire,Échéance,Payé le,Montant (XOF)', ...paid.map(line), '', 'FACTURES IMPAYÉES', 'Logement,Bien,Locataire,Échéance,Payé le,Montant (XOF)', ...unpaid.map(line), '', `Total perçu,${sum(paid)}`, `Total impayé,${sum(unpaid)}`, `Taux d'encaissement,${rate} %`].join('\n'))
    }
    if (fmt === 'syscohada') {
      const revenue = url.searchParams.get('revenue_account') ?? '707300'
      const out = ['Journal;Date;Compte;Libellé;Débit;Crédit']
      for (const r of rows) {
        const label = `Loyer ${r.l.unit.name} — ${tenant(r)}`
        out.push(`VE;${r.i.due_date};411000;${label};${Number(r.i.amount)};`, `VE;${r.i.due_date};${revenue};${label};;${Number(r.i.amount)}`)
        if (r.i.status === 'paid') out.push(`BQ;${r.i.paid_at.slice(0, 10)};521000;Encaissement ${label};${Number(r.i.amount)};`, `BQ;${r.i.paid_at.slice(0, 10)};411000;Encaissement ${label};;${Number(r.i.amount)}`)
      }
      return raw('text/csv', out.join('\n'))
    }
    const tr = r => `<tr><td>${r.l.unit.name}</td><td>${tenant(r)}</td><td>${r.i.due_date}</td><td style="text-align:right">${Number(r.i.amount).toLocaleString('fr-FR')} F</td></tr>`
    return raw('text/html', `<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:24px;color:#2b2a26"><h1 style="font-size:20px">Rapport comptable — ${month}</h1><p style="color:#777">Données de l'API factice locale.</p><h2 style="font-size:16px">Loyers payés</h2><table width="100%" cellpadding="6">${paid.map(tr).join('') || '<tr><td>Aucun</td></tr>'}</table><h2 style="font-size:16px">Loyers impayés</h2><table width="100%" cellpadding="6">${unpaid.map(tr).join('') || '<tr><td>Aucun</td></tr>'}</table><p><b>Total perçu :</b> ${sum(paid).toLocaleString('fr-FR')} F · <b>Total impayé :</b> ${sum(unpaid).toLocaleString('fr-FR')} F · <b>Taux d'encaissement :</b> ${rate} %</p></body>`)
  }
  if (req.method === 'GET' && /^\/pdf-jobs\/[^/]+$/.test(path)) return send(res, 200, { id: path.split('/').pop(), status: 'failed', error_message: 'API factice : pas de génération PDF.', download_url: null })
  // Préavis (#59) : l'API enregistre la date de départ prévue (`planned_departure_date`) et l'efface si le préavis est annulé.
  const noticeMatch = path.match(/^\/leases\/([^/]+)\/(give-notice|cancel-notice)$/)
  if (noticeMatch && req.method === 'POST') {
    const l = leases.find(x => x.id === noticeMatch[1] && x.tenant_id === account.id)
    if (!l) return send(res, 404, { message: 'Bail introuvable.' })
    if (noticeMatch[2] === 'give-notice') {
      if (l.status !== 'active' || l.renewal_intent === 'leave') return send(res, 400, { message: 'Bail non actif, ou préavis déjà donné.' })
      const departure = new Date()
      departure.setMonth(departure.getMonth() + (l.notice_period ?? 3))
      Object.assign(l, { renewal_intent: 'leave', renewal_intent_date: day(0), planned_departure_date: departure.toISOString().slice(0, 10) })
    } else {
      if (l.renewal_intent !== 'leave') return send(res, 400, { message: 'Bail non actif, ou aucun préavis en cours.' })
      Object.assign(l, { renewal_intent: 'undecided', renewal_intent_date: null, planned_departure_date: null })
    }
    return send(res, 201, { id: l.id, renewal_intent: l.renewal_intent, renewal_intent_date: l.renewal_intent_date, planned_departure_date: l.planned_departure_date })
  }
  // Avance et loyers payés d'avance, paiement automatique : lus et réglés par le locataire.
  const bufferMatch = /^\/leases\/([^/]+)\/(advance|prepaid)-buffer(\/top-up)?$/.exec(path)
  if (bufferMatch) {
    const l = leases.find(x => x.id === bufferMatch[1] && x.tenant_id === account.id)
    if (!l) return send(res, 404, { message: 'Bail introuvable.' })
    const kind = bufferMatch[2]
    const target = Number(l[`${kind}_target`] ?? 0)
    l.buffers ??= { advance: Math.round(Number(l.advance_target ?? 0) / 2), prepaid: 0 }
    if (req.method === 'POST') l.buffers[kind] = Math.min(target, l.buffers[kind] + Number(body.amount))
    return send(res, 200, { [`${kind}_balance`]: l.buffers[kind], [`${kind}_target`]: target, deposit_amount: Number(l.deposit_amount), entry_paid_at: l.entry_paid_at })
  }
  const autoDebit = /^\/leases\/([^/]+)\/auto-debit$/.exec(path)
  if (req.method === 'PATCH' && autoDebit) {
    const l = leases.find(x => x.id === autoDebit[1] && x.tenant_id === account.id)
    if (!l) return send(res, 404, { message: 'Bail introuvable.' })
    l.auto_debit_enabled = !!body.enabled
    return send(res, 200, { id: l.id, auto_debit_enabled: l.auto_debit_enabled })
  }
  // Bail envoyé, pas encore signé : retiré par le propriétaire ou refusé par le locataire.
  const withdrawMatch = /^\/leases\/([^/]+)\/withdraw$/.exec(path)
  if (withdrawMatch && req.method === 'PATCH') {
    const l = leases.find(x => x.id === withdrawMatch[1] && (x.tenant_id === account.id || x.landlord_id === account.id))
    if (!l) return send(res, 404, { message: 'Bail introuvable.' })
    if (l.status !== 'pending_signature') return send(res, 400, { message: 'Seul un bail envoyé et pas encore signé par le locataire peut être retiré.' })
    Object.assign(l, { status: 'terminated', end_date: day(0), signed_at_tenant: null })
    return send(res, 200, l)
  }
  if (req.method === 'GET' && path === '/payment/gateways') return send(res, 200, GATEWAYS)
  if (req.method === 'POST' && path === '/payment/checkout') {
    const g = GATEWAYS.find(x => x.id === body.gatewayId)
    if (!g) return send(res, 400, { message: 'Passerelle inconnue.' })
    if (!(Number(body.amount) >= 500)) return send(res, 400, { message: 'Montant minimum 500 FCFA' })
    const transactionId = `tx-${++txSeq}`
    payments.set(transactionId, { account: account.id, amount: Number(body.amount), confirmAt: Date.now() + 6000, paid: false, credited: false })
    if (g.type === 'FEDAPAY') {
      payments.get(transactionId).confirmAt = Infinity
      return send(res, 201, { mode: 'redirect', gateway: 'fedapay', transactionId, sandbox: true, instructions: { fr: '', en: '' }, url: `http://localhost:${PORT}${BASE}/fedapay-sandbox?tx=${transactionId}` })
    }
    return send(res, 201, { mode: 'ussd_push', gateway: g.type.toLowerCase(), transactionId, sandbox: true, instructions: { fr: "Aucune action requise : l'utilisateur reçoit une demande de paiement sur son téléphone.", en: '' } })
  }
  if (req.method === 'POST' && path === '/payment/verify-return') {
    const p = payments.get(body.transactionId)
    if (!p || p.account !== account.id) return send(res, 404, { message: 'Transaction non trouvée.' })
    if (!p.paid && Date.now() < p.confirmAt) return send(res, 200, { verified: false, amount: p.amount, alreadyCredited: false })
    p.paid = true
    const already = p.credited
    if (!p.credited) { const w = walletOf(account.id); w.total += p.amount; w.savings += p.amount; p.credited = true }
    return send(res, 200, { verified: true, amount: p.amount, alreadyCredited: already })
  }
  if (req.method === 'POST' && path === '/wallet/pay-rent') {
    const lease = leases.find(l => l.id === body.leaseId && l.tenant_id === account.id)
    const inv = lease?.invoices.find(i => i.id === body.invoiceId)
    if (!lease || !inv) return send(res, 400, { message: "Bail introuvable ou vous n'êtes pas le locataire autorisé." })
    if (inv.status === 'paid') return send(res, 400, { message: 'Cette échéance est déjà payée.' })
    const w = walletOf(account.id); const amount = Number(inv.amount)
    if (w.total < amount) return send(res, 400, { message: `Solde insuffisant : ${w.total} FCFA disponibles, ${amount} FCFA dus.` })
    w.total -= amount; w.savings = Math.min(w.savings, w.total); inv.status = 'paid'; inv.paid_at = new Date().toISOString()
    transactionsOf(account.id).push(txOf(`tx-${Date.now()}`, -amount, 'rent', inv.paid_at))
    return send(res, 201, { success: true, transaction_id: `rent-${inv.id}` })
  }
  // Signature du locataire : le bail passe à « signé » (caution et avance à payer), comme l'API.
  const signMatch = /^\/leases\/([^/]+)\/sign$/.exec(path)
  if (req.method === 'PATCH' && signMatch) {
    const lease = leases.find(l => l.id === signMatch[1] && l.tenant_id === account.id)
    if (!lease) return send(res, 404, { message: 'Bail introuvable.' })
    if (lease.status !== 'pending_signature') return send(res, 400, { message: "Ce bail n'attend pas votre signature." })
    Object.assign(lease, { status: 'signed', signed_at_tenant: new Date().toISOString() })
    return send(res, 200, { id: lease.id, status: lease.status, signed_at_tenant: lease.signed_at_tenant, signed_at_landlord: lease.signed_at_landlord, tenant_id: lease.tenant_id, landlord_id: lease.landlord_id })
  }
  const entry = /^\/leases\/([^/]+)\/entry-payment$/.exec(path)
  if (req.method === 'POST' && entry) {
    const lease = leases.find(l => l.id === entry[1] && l.tenant_id === account.id)
    if (!lease || lease.status !== 'signed') return send(res, 400, { message: "Ce bail n'attend pas de paiement d'entrée." })
    const total = Number(lease.deposit_amount) + Number(lease.advance_target) + Number(lease.prepaid_target)
    const w = walletOf(account.id)
    if (w.total < total) return send(res, 400, { message: `Solde insuffisant : ${w.total} FCFA disponibles, ${total} FCFA dus.` })
    w.total -= total; w.savings = Math.min(w.savings, w.total); lease.status = 'active'; lease.entry_paid_at = new Date().toISOString()
    lease.invoices = [{ id: `${lease.id}-inv-1`, amount: `${lease.signed_rent}.00`, due_date: day(30), status: 'pending' }]
    return send(res, 201, { success: true })
  }
  /* Biens du propriétaire de test : le F3 loué et les trois annonces publiques (un autre compte n'en a aucun). */
  if (req.method === 'GET' && path === '/property/owner/me') {
    const data = account.id === LANDLORD_ID ? OWNED : []
    return send(res, 200, { data, total: data.length, page: 1, limit: 100, totalPages: 1 })
  }
  const ownedUnit = /^\/property\/([^/]+)\/units\/([^/]+)$/.exec(path)
  if (req.method === 'PATCH' && ownedUnit && account.id === LANDLORD_ID) {
    const u = OWNED.find(p => p.id === ownedUnit[1])?.units.find(x => x.id === ownedUnit[2])
    if (!u) return send(res, 404, { message: 'Logement introuvable.' })
    Object.assign(u, body, body.price != null ? { price: String(body.price) } : {})
    return send(res, 200, u)
  }
  const pricingRoute = /^\/units\/([^/]+)\/pricing(?:\/([^/]+))?$/.exec(path)
  if (pricingRoute && req.method !== 'GET' && account.id === LANDLORD_ID && unitById(pricingRoute[1])) {
    const grid = pricingOf(unitById(pricingRoute[1]))
    if (req.method === 'POST' && !pricingRoute[2]) {
      if (grid.some(x => x.billing_frequency === body.billing_frequency)) return send(res, 409, { message: 'Ce rythme a déjà un tarif.' })
      const created = { id: `pr-${pricingRoute[1]}-${Date.now()}`, unit_id: pricingRoute[1], billing_frequency: body.billing_frequency, price: String(body.price), is_available: true, min_periods: Number(body.min_periods ?? 1) }
      grid.push(created)
      return send(res, 201, created)
    }
    const i = grid.findIndex(x => x.id === pricingRoute[2])
    if (i < 0) return send(res, 404, { message: 'Tarif introuvable.' })
    if (req.method === 'PATCH') { Object.assign(grid[i], body, body.price != null ? { price: String(body.price) } : {}); return send(res, 200, grid[i]) }
    if (req.method === 'DELETE') { grid.splice(i, 1); return send(res, 200, { success: true }) }
  }
  const blockRoute = /^\/units\/([^/]+)\/availability-blocks(?:\/([^/]+))?$/.exec(path)
  if (blockRoute && account.id === LANDLORD_ID && unitById(blockRoute[1])) {
    const list = manualBlocks.get(blockRoute[1]) ?? []
    manualBlocks.set(blockRoute[1], list)
    if (req.method === 'POST' && !blockRoute[2]) {
      const created = { id: `blk-${Date.now()}`, unit_id: blockRoute[1], start_date: body.start_date, end_date: body.end_date, blocked_by: 'manual', reference_id: null, note: body.note ?? null, created_at: new Date().toISOString() }
      list.push(created)
      return send(res, 201, created)
    }
    if (req.method === 'DELETE' && blockRoute[2]) { manualBlocks.set(blockRoute[1], list.filter(b => b.id !== blockRoute[2])); return send(res, 200, { success: true }) }
  }
  const waitRoute = /^\/units\/([^/]+)\/waitlist(?:\/([^/]+))?$/.exec(path)
  if (waitRoute && account.id === LANDLORD_ID) {
    const list = landlordWaitlists.get(waitRoute[1]) ?? []
    if (req.method === 'GET' && !waitRoute[2]) return send(res, 200, list)
    if (req.method === 'DELETE' && waitRoute[2]) { landlordWaitlists.set(waitRoute[1], list.filter(w => w.tenant.id !== waitRoute[2])); res.writeHead(204, { 'access-control-allow-origin': '*' }); return res.end() }
  }
  /* Candidature : enregistrée (visible dans « Mes démarches » du candidat et dans les candidatures du propriétaire) ; le message reçu par le propriétaire s'affiche dans ce terminal. */
  if (req.method === 'POST' && path === '/rental/requests') {
    const u = unitById(body.unit_id)
    const p = u && OWNED.find(x => x.id === u.property_id)
    if (!u || u.unit_status !== 'available') return send(res, 409, { message: 'Ce logement ne prend pas de candidature.' })
    const created = {
      id: `request-${Date.now()}`, unit_id: u.id, tenant_id: account.id, status: 'pending', message: body.message ?? null,
      desired_move_in_at: body.desired_move_in_at ?? null, created_at: new Date().toISOString(), responded_at: null, conversation_id: null,
      unit: { ...unitRef(u.id, u.name, p.id, p.name, `${p.neighborhood.name}, ${p.city.name}`, u.price), caution_months: u.caution_months, avance_months: u.avance_months },
      tenant: account.id === TENANT_ID ? AWA : candidate(account.id, account.first_name ?? 'Candidat', account.last_name ?? '', null, 0, false)
    }
    rentalRequests.unshift(created)
    console.log('  → candidature reçue :', JSON.stringify({ logement: u.name, message: created.message, entree: created.desired_move_in_at }))
    return send(res, 201, created)
  }
  /* Retenir prépare un bail brouillon et refuse les autres candidatures en attente du logement ; refuser ne prévient personne. */
  const rrAction = /^\/rental\/requests\/([^/]+)\/(accept|reject|withdraw)$/.exec(path)
  if (req.method === 'PATCH' && rrAction) {
    const r = rentalRequests.find(x => x.id === rrAction[1])
    if (!r) return send(res, 404, { message: 'Candidature introuvable.' })
    if (r.status !== 'pending') return send(res, 409, { message: 'Cette candidature a déjà été traitée.' })
    const now = new Date().toISOString()
    if (rrAction[2] === 'withdraw') {
      if (r.tenant_id !== account.id) return send(res, 403, { message: 'Accès refusé.' })
      Object.assign(r, { status: 'withdrawn', responded_at: now })
      return send(res, 200, r)
    }
    if (account.id !== LANDLORD_ID) return send(res, 403, { message: 'Accès refusé.' })
    Object.assign(r, { status: rrAction[2] === 'accept' ? 'accepted' : 'rejected', responded_at: now })
    if (rrAction[2] === 'accept') {
      rentalRequests.filter(x => x.unit_id === r.unit_id && x.status === 'pending').forEach(x => Object.assign(x, { status: 'rejected', responded_at: now }))
      const u = unitById(r.unit_id)
      const prop = OWNED.find(x => x.id === u.property_id)
      const rent = Number(u.price)
      leases.push({
        id: `lease-draft-${leases.length + 1}`, status: 'draft', signed_rent: String(rent),
        deposit_amount: String(rent * Math.min(r.unit.caution_months ?? 2, 3)), advance_target: String(rent * Math.min(r.unit.avance_months ?? 0, 3)), prepaid_target: '0',
        start_date: (r.desired_move_in_at ?? now).slice(0, 10), end_date: null, auto_debit_enabled: false, contract_type: 'standard', billing_frequency: 'monthly', notice_period: 3,
        signed_at_landlord: null, signed_at_tenant: null, entry_paid_at: null, created_at: now,
        tenant_id: r.tenant_id, tenant: { id: r.tenant_id, first_name: r.tenant.first_name, last_name: r.tenant.last_name },
        landlord_id: LANDLORD_ID, landlord: { id: LANDLORD_ID, first_name: 'Koffi', last_name: 'Proprietaire' },
        property: { id: prop.id, name: prop.name }, unit: { id: u.id, name: u.name }, unit_id: u.id, invoices: []
      })
    }
    console.log(`  → candidature ${r.id} ${r.status === 'accepted' ? 'retenue (bail brouillon préparé)' : 'refusée'}`)
    return send(res, 200, r)
  }
  const convMessage = /^\/messaging\/conversations\/([^/]+)\/messages$/.exec(path)
  if (req.method === 'POST' && convMessage && account.id === LANDLORD_ID) {
    console.log('  → message envoyé :', JSON.stringify({ conversation: convMessage[1], texte: body.content }))
    return send(res, 201, { id: `msg-${Date.now()}`, conversation_id: convMessage[1], sender_id: account.id, content: body.content, created_at: new Date().toISOString() })
  }
  if (req.method === 'GET' && path === '/team/my') return send(res, 200, account.id === LANDLORD_ID ? MY_TEAM : { team: null, members: [], invitations: [] })
  if (req.method === 'GET' && path === '/team/role-presets') return send(res, 200, account.id === LANDLORD_ID ? ROLE_PRESETS : [])
  if (req.method === 'POST' && path === '/team/invite') {
    // Mêmes e-mail et biens qu'une invitation en attente : l'API la recrée avec un nouveau jeton (bouton « Nouveau lien »).
    MY_TEAM.invitations = MY_TEAM.invitations.filter(i => i.email !== body.email)
    const preset = TEAM_REGISTRY.presets[body.role_preset]
    const inv = { id: `invite-${Date.now()}`, email: body.email, role_preset: body.role_preset ?? null, custom_preset_name: ROLE_PRESETS.find(r => r.id === body.custom_preset_id)?.name ?? null, permissions: body.permissions ?? preset?.permissions ?? [], property_ids: body.property_ids ?? [], status: 'pending', expires_at: day(7) }
    MY_TEAM.invitations.push(inv)
    console.log('  → invitation envoyée :', body.email)
    return send(res, 201, { type: 'email', invitation_id: inv.id, token: `tok-${inv.id}`, expires_at: inv.expires_at, email_sent: false, message: 'Invitation créée.' })
  }
  const teamItem = path.match(/^\/team\/(members|invitations|role-presets)\/([^/]+)$/)
  if (teamItem && ['PATCH', 'DELETE'].includes(req.method)) {
    const list = teamItem[1] === 'members' ? MY_TEAM.members : teamItem[1] === 'invitations' ? MY_TEAM.invitations : ROLE_PRESETS
    const i = list.findIndex(x => x.id === teamItem[2])
    if (i < 0) return send(res, 404, { message: 'Introuvable.' })
    if (req.method === 'DELETE') { list.splice(i, 1); return send(res, 204) }
    if (body.property_ids) body.properties = OWNED.filter(p => body.property_ids.includes(p.id)).map(p => ({ id: p.id, name: p.name }))
    Object.assign(list[i], body)
    return send(res, 200, list[i])
  }
  if (req.method === 'GET' && path === '/bookings/landlord') return send(res, 200, account.id === LANDLORD_ID ? landlordBookings : [])
  if (req.method === 'GET' && path === '/promo-codes/mine') return send(res, 200, account.id === LANDLORD_ID ? promoCodes : [])
  if (req.method === 'POST' && path === '/promo-codes') {
    const scope = { unit: body.unit_id, property: body.property_id }
    const created = promoOf(`promo-${Date.now()}`, body.code ?? null, scope, body.referred_discount_type, body.referred_discount_value, { valid_from: body.valid_from ?? null, valid_until: body.valid_until ?? null, max_uses: body.max_uses ?? null, constraints: body.constraints ?? null, created_at: new Date().toISOString() })
    promoCodes.unshift(created)
    return send(res, 201, created)
  }
  const promoRoute = path.match(/^\/promo-codes\/([^/]+)$/)
  if (promoRoute && ['PATCH', 'DELETE'].includes(req.method)) {
    const i = promoCodes.findIndex(p => p.id === promoRoute[1])
    if (i < 0) return send(res, 404, { message: 'Code introuvable.' })
    if (req.method === 'DELETE') { promoCodes.splice(i, 1); return send(res, 200, { success: true }) }
    const { id, ...changes } = body
    Object.assign(promoCodes[i], changes, { updated_at: new Date().toISOString() })
    return send(res, 200, promoCodes[i])
  }
  if (req.method === 'GET' && path === '/agent-mandates/managed') return send(res, 200, account.id === LANDLORD_ID ? mandates : [])
  if (req.method === 'GET' && path === '/agent-mandates/mine') return send(res, 200, [])
  if (req.method === 'POST' && path === '/agent-mandates') {
    const created = mandateOf(`mandate-${Date.now()}`, { id: `user-agent-${Date.now()}`, first_name: null, last_name: null, avatar_url: null, email: body.agent_email ?? null, phone_number: body.agent_phone_number ?? null }, 'pending', new Date().toISOString())
    mandates.unshift(created)
    return send(res, 201, created)
  }
  const mandateAction = path.match(/^\/agent-mandates\/([^/]+)\/(respond|revoke)$/)
  if (mandateAction && req.method === 'PATCH') {
    const m = mandates.find(x => x.id === mandateAction[1])
    if (!m) return send(res, 404, { message: 'Mandat introuvable.' })
    m.status = mandateAction[2] === 'revoke' ? 'revoked' : body.action === 'accept' ? 'active' : 'rejected'
    return send(res, 200, m)
  }
  if (req.method === 'GET' && path === '/signals') {
    const status = url.searchParams.get('status')
    return send(res, 200, signals.filter(x => (role === 'tenant' ? x.author_id === account.id : x.landlord_id === account.id) && (!status || x.status === status)))
  }
  if (req.method === 'POST' && path === '/signals') {
    const created = signalOf(`signal-${Date.now()}`, body.signal_type, body.priority ?? 'medium', 'open', body.title, body.description, new Date().toISOString(), { author_id: account.id, unit_id: body.unit_id })
    signals.unshift(created)
    console.log('  → signalement créé :', body.title)
    return send(res, 201, created)
  }
  /* Visites : réponses du propriétaire, annulation par l'un ou l'autre. */
  const visitAction = /^\/visits\/([^/]+)\/(confirm|reject|complete|reschedule|cancel)$/.exec(path)
  if (req.method === 'PATCH' && visitAction) {
    const v = visits.find(x => x.id === visitAction[1])
    if (!v) return send(res, 404, { message: 'Visite introuvable.' })
    const action = visitAction[2]
    if (action === 'confirm' || action === 'reschedule') Object.assign(v, { status: 'confirmed', confirmed_at: body.confirmed_at ?? v.requested_at })
    else if (action === 'reject') Object.assign(v, { status: 'rejected', rejection_reason: body.reason ?? null })
    else if (action === 'complete') v.status = 'completed'
    else Object.assign(v, { status: 'cancelled', cancelled_by: account.id })
    console.log('  → visite', v.id, action, JSON.stringify(body))
    return send(res, 200, v)
  }
  /* Demande de logement du locataire : propositions reçues, fermeture. */
  const myRequest = /^\/housing-requests\/([^/]+)\/(responses|close)$/.exec(path)
  if (myRequest && myRequest[1] !== 'responses') {
    const r = housingRequests.find(x => x.id === myRequest[1])
    if (!r || account.id !== TENANT_ID) return send(res, 404, { message: 'Demande introuvable.' })
    if (req.method === 'PATCH') { Object.assign(r, { status: 'closed', closed_at: new Date().toISOString() }); return send(res, 200, r) }
    const landlord = { id: LANDLORD_ID, first_name: 'Koffi', last_name: 'Proprietaire' }
    const proposal = (n, u, message, daysAgo) => ({ id: `prop-${n}`, unit_id: u.id, landlord_id: LANDLORD_ID, message, conversation_id: `conv-prop-${n}`, created_at: at(-daysAgo, 11), landlord, unit: { id: u.id, name: u.name, price: u.price, unit_status: 'available', property_id: u.property_id } })
    return send(res, 200, [proposal(1, UNITS.deuxPieces, 'Bonjour, ce 2 pièces est libre dès le mois prochain. Une visite vous intéresse ?', 3), proposal(2, UNITS.villa, null, 6)])
  }
  /* Décisions du propriétaire sur un bail et sur un séjour payé. */
  const leaseAction = /^\/leases\/([^/]+)(?:\/(send|terminate|cancel-unpaid))?$/.exec(path)
  if ((req.method === 'PATCH' || req.method === 'DELETE') && leaseAction && account.id === LANDLORD_ID) {
    const l = leases.find(x => x.id === leaseAction[1])
    if (!l) return send(res, 404, { message: 'Bail introuvable.' })
    console.log('  → bail :', l.id, req.method, leaseAction[2] ?? '', JSON.stringify(body))
    if (req.method === 'DELETE') { leases.splice(leases.indexOf(l), 1); return send(res, 200, { deleted: true }) }
    if (leaseAction[2] === 'send') Object.assign(l, { status: 'pending_signature', signed_at_landlord: new Date().toISOString() })
    else if (leaseAction[2]) Object.assign(l, { status: 'terminated', end_date: day(0) })
    else Object.assign(l, { signed_rent: String(body.monthlyRent), deposit_amount: String(body.depositAmount), start_date: body.startDate, end_date: body.endDate, notice_period: body.noticePeriod, contract_type: body.contractType })
    return send(res, 200, l)
  }
  const hostCancel = /^\/bookings\/([^/]+)\/cancel-by-host$/.exec(path)
  if (req.method === 'PATCH' && hostCancel) {
    const b = landlordBookings.find(x => x.id === hostCancel[1])
    if (!b) return send(res, 404, { message: 'Séjour introuvable.' })
    b.status = 'cancelled'
    return send(res, 200, { ...b, refund: { rule: 'host_full', amount_paid: Number(b.total_price), refunded_amount: Number(b.total_price), host_kept_amount: 0 } })
  }
  /* Photos d'un signalement : une image unie, de couleur différente pour chacune. */
  const signalPhoto = path.match(/^\/signals\/([^/]+)\/attachments\/(\d+)\/download$/)
  if (req.method === 'GET' && signalPhoto) {
    const fill = ['#7f9c8a', '#b98b6a', '#6f86a3'][Number(signalPhoto[2]) % 3]
    res.writeHead(200, { 'content-type': 'image/svg+xml' })
    return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${fill}"/><circle cx="400" cy="300" r="140" fill="#ffffff55"/></svg>`)
  }
  const signalRoute = path.match(/^\/signals\/([^/]+)$/)
  if (signalRoute) {
    const sig = signals.find(x => x.id === signalRoute[1])
    if (!sig) return send(res, 404, { message: 'Signalement introuvable.' })
    if (req.method === 'GET') return send(res, 200, sig)
    if (req.method === 'PATCH') {
      Object.assign(sig, body, { updated_at: new Date().toISOString() }, body.status === 'resolved' ? { resolved_by: account.id, resolved_at: new Date().toISOString() } : {})
      console.log('  → signalement mis à jour :', sig.id, JSON.stringify(body))
      return send(res, 200, sig)
    }
  }
  const invList = path.match(/^\/inventories\/(lease|booking)\/([^/]+)$/)
  if (req.method === 'GET' && invList) return send(res, 200, inventories.filter(i => i[`${invList[1]}_id`] === invList[2]))
  if (req.method === 'POST' && path === '/inventories') {
    const booking = landlordBookings.find(b => b.id === body.booking_id)
    const lease = leases.find(l => l.id === body.lease_id)
    const now = new Date().toISOString()
    const created = { id: `inv-${Date.now()}`, lease_id: body.lease_id ?? null, booking_id: body.booking_id ?? null, type: body.type, status: 'draft', rooms: [], general_comment: null, meter_readings: null, tenant_id: booking?.tenant_id ?? lease?.tenant_id ?? TENANT_ID, landlord_id: account.id, tenant_signature: null, landlord_signature: null, signed_at: null, created_at: now, updated_at: now }
    inventories.push(created)
    console.log('  → état des lieux créé :', created.type, created.booking_id ?? created.lease_id)
    return send(res, 201, created)
  }
  const invRoute = path.match(/^\/inventories\/([^/]+?)(?:\/(send|sign))?$/)
  if (invRoute && !['lease', 'booking'].includes(invRoute[1])) {
    const inv = inventories.find(i => i.id === invRoute[1])
    if (!inv) return send(res, 404, { message: 'État des lieux introuvable.' })
    const now = new Date().toISOString()
    if (req.method === 'GET' && !invRoute[2]) return send(res, 200, inv)
    if (req.method === 'PATCH' && !invRoute[2]) { Object.assign(inv, body, { updated_at: now }); return send(res, 200, inv) }
    if (req.method === 'PATCH' && invRoute[2] === 'send') { Object.assign(inv, { status: 'pending_signature', updated_at: now }); return send(res, 200, inv) }
    if (req.method === 'PATCH' && invRoute[2] === 'sign' && body.signature) {
      inv[account.id === inv.landlord_id ? 'landlord_signature' : 'tenant_signature'] = body.signature
      if (inv.landlord_signature && inv.tenant_signature) Object.assign(inv, { status: 'signed', signed_at: now })
      inv.updated_at = now
      return send(res, 200, inv)
    }
  }
  /* ---- Artisans : interventions, offres, partenariats ---- */
  if (req.method === 'GET' && path === '/artisan-requests/my') {
    return send(res, 200, artisanRequests.filter(r => role === 'artisan' ? r.target_artisan_id === account.id : r.requester_id === account.id))
  }
  if (req.method === 'GET' && path === '/artisan-requests/open') {
    if (role !== 'artisan') return send(res, 403, { message: 'Réservé aux artisans.' })
    const trade = url.searchParams.get('trade')
    const partnerOf = new Set(partnerships.filter(p => p.artisan_id === account.id && p.status === 'active').map(p => p.manager_id))
    const open = artisanRequests.filter(r => !r.target_artisan_id && r.status === 'open' && (!trade || r.trade_reference_id === trade) && (!r.restricted_to_partners || partnerOf.has(r.requester_id)))
    return send(res, 200, { data: open, total: open.length })
  }
  if (req.method === 'POST' && path === '/artisan-requests') {
    const created = artisanRequest(`ar-${Date.now()}`, body.trade_reference_id, body.unit_id, body.target_artisan_id ?? null, 'open', body.description, { restricted_to_partners: !!body.restricted_to_partners, signal_id: body.signal_id ?? null, created_at: new Date().toISOString() })
    artisanRequests.unshift(created)
    console.log('  → demande d\'intervention :', created.target_artisan_id ? `à ${created.target_artisan?.first_name}` : 'poste public')
    return send(res, 201, created)
  }
  const arOffers = path.match(/^\/artisan-requests\/([^/]+)\/offers$/)
  if (arOffers && req.method === 'GET') return send(res, 200, artisanOffers.filter(o => o.artisan_request_id === arOffers[1]))
  if (arOffers && req.method === 'POST') {
    artisanOffers.filter(o => o.artisan_request_id === arOffers[1] && o.status === 'pending').forEach(o => { o.status = 'superseded' })
    const offer = offerOf(`offer-${Date.now()}`, arOffers[1], account.id, body.price, body.warranty_days, body.retention_percentage, 'pending', new Date().toISOString())
    artisanOffers.push(offer)
    return send(res, 201, offer)
  }
  const offerRespond = path.match(/^\/artisan-requests\/offers\/([^/]+)\/respond$/)
  if (offerRespond && req.method === 'PATCH') {
    const offer = artisanOffers.find(o => o.id === offerRespond[1])
    if (!offer) return send(res, 404, { message: 'Offre introuvable.' })
    offer.status = body.action === 'accept' ? 'accepted' : 'rejected'
    const r = artisanRequests.find(x => x.id === offer.artisan_request_id)
    if (r && body.action === 'accept') Object.assign(r, { status: 'agreed', agreed_offer_id: offer.id })
    return send(res, 200, offer)
  }
  const arAction = path.match(/^\/artisan-requests\/([^/]+)\/(cancel|pay|complete|apply|review|dispute)$/)
  if (arAction) {
    const r = artisanRequests.find(x => x.id === arAction[1])
    if (!r) return send(res, 404, { message: 'Demande introuvable.' })
    const offer = artisanOffers.find(o => o.id === r.agreed_offer_id)
    const now = new Date().toISOString()
    switch (arAction[2]) {
      case 'cancel':
        r.status = 'cancelled'
        artisanRequests.filter(x => x.public_posting_id === r.id && x.status === 'open').forEach(x => { x.status = 'cancelled' })
        return send(res, 200, r)
      case 'pay':
        if (walletOf(account.id).total < Number(offer?.price ?? 0)) return send(res, 400, { message: 'Solde insuffisant.' })
        walletOf(account.id).total -= Number(offer?.price ?? 0)
        transactionsOf(account.id).push(txOf(`tx-${Date.now()}`, -Number(offer?.price ?? 0), 'artisan_intervention_payment', now))
        Object.assign(r, { status: 'in_progress', paid_at: now, retained_amount: String(Math.round(Number(offer?.price ?? 0) * (offer?.retention_percentage ?? 0) / 100)) })
        console.log('  → intervention payée :', r.id)
        return send(res, 200, { success: true })
      case 'complete':
        Object.assign(r, { status: Number(r.retained_amount) > 0 ? 'completed' : 'closed', completed_at: now, warranty_expires_at: day(offer?.warranty_days ?? 30) })
        return send(res, 200, r)
      case 'apply': {
        const mine = { ...r, id: `ar-apply-${Date.now()}`, public_posting_id: r.id, target_artisan_id: account.id, target_artisan: partyOf(account.id), created_at: now }
        artisanRequests.push(mine)
        console.log('  → candidature artisan sur', r.id)
        return send(res, 201, mine)
      }
      case 'review': {
        const review = { id: `review-${Date.now()}`, artisan_request_id: r.id, reviewer_id: account.id, artisan_id: r.target_artisan_id, rating: body.rating, comment: body.comment ?? null, created_at: now }
        artisanReviews.push(review)
        return send(res, 201, review)
      }
      case 'dispute':
        Object.assign(r, { disputed_at: now, dispute_reason: body.reason })
        return send(res, 200, r)
    }
  }
  if (req.method === 'GET' && /^\/artisan-requests\/[^/]+\/dispute\/resolutions$/.test(path)) return send(res, 200, [])
  if (req.method === 'GET' && path === '/artisans') {
    const trade = url.searchParams.get('trade')
    const found = ARTISANS.filter(a => a.is_visible && (!trade || a.trade_reference_id === trade))
    return send(res, 200, { data: found, total: found.length, page: 1, limit: 20 })
  }
  if (path === '/artisans/me') {
    const me = ARTISANS.find(a => a.user_id === account.id)
    if (req.method === 'PATCH' && me) Object.assign(me, body)
    return send(res, 200, me ?? null)
  }
  const artisanReviewsRoute = path.match(/^\/artisans\/([^/]+)\/reviews$/)
  if (req.method === 'GET' && artisanReviewsRoute) {
    // L'écran passe l'id du profil artisan ; on accepte aussi l'id du compte.
    const a = ARTISANS.find(x => x.id === artisanReviewsRoute[1] || x.user_id === artisanReviewsRoute[1])
    return send(res, 200, artisanReviews.filter(r => r.artisan_id === a?.user_id))
  }
  if (req.method === 'GET' && path === '/artisan-partnerships/mine') {
    return send(res, 200, partnerships.filter(p => role === 'artisan' ? p.artisan_id === account.id : p.manager_id === account.id))
  }
  if (req.method === 'POST' && path === '/artisan-partnerships') {
    const created = partnershipOf(`partner-${Date.now()}`, body.artisan_id, 'pending', new Date().toISOString())
    partnerships.push(created)
    return send(res, 201, created)
  }
  const partnerAction = path.match(/^\/artisan-partnerships\/([^/]+)\/(end|respond)$/)
  if (partnerAction && req.method === 'PATCH') {
    const p = partnerships.find(x => x.id === partnerAction[1])
    if (!p) return send(res, 404, { message: 'Partenariat introuvable.' })
    p.status = partnerAction[2] === 'end' ? 'ended' : body.action === 'accept' ? 'active' : 'rejected'
    return send(res, 200, p)
  }
  if (req.method === 'POST' && path === '/team/role-presets') {
    const preset = { id: `preset-${Date.now()}`, name: body.name, permissions: body.permissions ?? [] }
    ROLE_PRESETS.push(preset)
    return send(res, 201, preset)
  }
  if (req.method === 'POST' && path === '/property') {
    console.log('  → bien créé :', JSON.stringify({ name: body.name, building_type: body.building_type, city_id: body.city_id }))
    // Gardé en mémoire : l'assistant de création le relit après un rechargement (`?id=`).
    const draft = { id: `prop-new-${Date.now()}`, owner_id: account.id, address: null, neighborhood_id: null, gps_latitude: null, gps_longitude: null, description: {}, status: 'active', is_publicly_listed: true, ...body, media: [], units: [] }
    DRAFTS.set(draft.id, draft)
    return send(res, 201, draft)
  }
  /* Photos de l'assistant : l'envoi rend une des photos de démonstration, puis le média est rattaché au bien créé. */
  if (req.method === 'POST' && path === '/property/upload-image') {
    uploadCount += 1
    return send(res, 201, { url: PHOTO(((uploadCount - 1) % 3) + 1) })
  }
  if (req.method === 'POST' && path === '/property/media') {
    const draft = DRAFTS.get(body.property_id)
    if (!draft) return send(res, 404, { message: 'Bien introuvable.' })
    const media = { id: `m-${draft.id}-${draft.media.length + 1}-${Date.now()}`, url: body.url, type: 'image', rank: body.rank ?? draft.media.length + 1, is_primary: !!body.is_primary }
    draft.media.push(media)
    return send(res, 201, media)
  }
  /* Tableau de bord pro : chiffres plausibles pour le propriétaire de test (un compte sans bien voit des zéros). */
  if (req.method === 'GET' && (path === '/property/landlord/stats' || path === '/property/landlord/stats/advanced')) {
    const owns = leases.some(l => l.landlord_id === account.id)
    if (!owns) return send(res, 200, { totalProperties: 0, totalUnits: 0, occupiedUnits: 0, occupancyRate: 0, activeLeases: 0, totalRevenue: 0, revenueThisMonth: 0, overdueInvoices: 0, overdueAmount: 0, collectionRate: 100, alerts: [], monthlyRevenue: [], properties: [] })
    const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
    return send(res, 200, {
      totalProperties: 2, totalUnits: 5, occupiedUnits: 3, occupancyRate: 60, activeLeases: 3,
      totalRevenue: 1290000, revenueThisMonth: 150000, overdueInvoices: 1, overdueAmount: 90000, collectionRate: 83,
      alerts: [
        { type: 'overdue_invoice', severity: 'danger', message: '1 loyer en retard : 90 000 F (Appartement F3).', metadata: null },
        ...(() => { const n = rentalRequests.filter(r => r.status === 'pending').length; return n ? [{ type: 'rental_request', severity: 'info', message: `${n} candidature${n > 1 ? 's attendent' : ' attend'} votre réponse.`, metadata: null }] : [] })()
      ],
      monthlyRevenue: months.map((month, i) => ({ month, revenue: [180000, 240000, 240000, 300000, 180000, 150000][i], overdue: i === 5 ? 90000 : 0 })),
      properties: [
        { id: 'prop-1', title: 'Résidence Étoile', city: 'Cotonou', totalUnits: 3, occupiedUnits: 2, occupancyRate: 67, revenueThisMonth: 90000, overdueAmount: 90000 },
        { id: 'prop-2', title: 'Villa Fidjrossè', city: 'Cotonou', totalUnits: 2, occupiedUnits: 1, occupancyRate: 50, revenueThisMonth: 60000, overdueAmount: 0 }
      ]
    })
  }
  /* « Mes démarches » : seul le locataire de test en a ; le séjour à payer reste à payer 12 minutes à chaque lecture. */
  const mine = account.id === TENANT_ID
  const landlordSide = url.searchParams.get('role') === 'landlord' || url.searchParams.get('for') === 'landlord'
  const ownsUnit = r => account.id === LANDLORD_ID && OWNED.some(p => p.id === (r.unit?.property_id ?? r.property_id))
  if (req.method === 'GET' && path === '/visits') return send(res, 200, landlordSide ? visits.filter(ownsUnit) : visits.filter(v => v.tenant_id === account.id))
  if (req.method === 'GET' && path === '/rental/requests') return send(res, 200, rentalRequests.filter(r => (landlordSide ? ownsUnit(r) : r.tenant_id === account.id)))
  if (req.method === 'GET' && path === '/bookings/mine') {
    return send(res, 200, mine ? bookings.map(b => (b.status === 'pending_payment' ? { ...b, expires_at: new Date(Date.now() + 12 * 60000).toISOString() } : b)) : [])
  }
  /* Vitrine des demandes (#35) : ville, quartier, type et fréquence en égalité stricte ; budget, chambres et ameublement
     décrivent ce que le propriétaire propose — une demande qui ne précise pas le critère reste affichée. */
  if (req.method === 'GET' && path === '/housing-requests/open') {
    const sp = url.searchParams
    const num = k => (sp.get(k) ? Number(sp.get(k)) : null)
    const strict = (k, v) => !sp.get(k) || v === sp.get(k)
    const minBudget = num('min_budget'), maxBudget = num('max_budget'), beds = num('min_bedrooms')
    const found = OPEN_REQUESTS.filter(r =>
      strict('city_id', r.city_id) && strict('neighborhood_id', r.neighborhood_id) && strict('unit_type_reference_id', r.unit_type_reference_id) &&
      strict('desired_billing_frequency', r.desired_billing_frequency) &&
      (minBudget === null || r.budget_max === null || Number(r.budget_max) >= minBudget) &&
      (maxBudget === null || r.budget_min === null || Number(r.budget_min) <= maxBudget) &&
      (beds === null || r.min_bedrooms === null || r.min_bedrooms <= beds) &&
      (!sp.get('desired_furnished_level') || r.desired_furnished_level === null || r.desired_furnished_level === sp.get('desired_furnished_level')))
    const limit = Number(sp.get('limit') ?? 20)
    const page = Number(sp.get('page') ?? 1)
    return send(res, 200, { data: found.slice((page - 1) * limit, page * limit), total: found.length, page, limit, totalPages: Math.max(1, Math.ceil(found.length / limit)) })
  }
  if (req.method === 'GET' && path === '/housing-requests/responses/mine') return send(res, 200, housingResponses.filter(r => r.landlord_id === account.id))
  const respondMatch = path.match(/^\/housing-requests\/([^/]+)\/respond$/)
  if (respondMatch && req.method === 'POST') {
    if (!OPEN_REQUESTS.some(r => r.id === respondMatch[1])) return send(res, 404, { message: 'Demande introuvable.' })
    if (housingResponses.some(r => r.housing_request_id === respondMatch[1] && r.unit_id === body.unit_id)) return send(res, 400, { message: 'Ce logement est déjà proposé pour cette demande.' })
    const response = { id: `hresp-${housingResponses.length + 1}`, housing_request_id: respondMatch[1], unit_id: body.unit_id, landlord_id: account.id, message: body.message ?? null, conversation_id: `conv-${respondMatch[1]}`, created_at: new Date().toISOString() }
    housingResponses.push(response)
    return send(res, 201, response)
  }
  if (req.method === 'GET' && path === '/housing-requests/my') return send(res, 200, mine ? housingRequests : [])
  // Messagerie vide pour les autres comptes : de quoi voir l'écran « Aucune conversation ». Le locataire de test garde son compteur de 3 non lus.
  if (req.method === 'GET' && path === '/messaging/conversations' && !mine) return send(res, 200, [])
  if (req.method === 'GET' && path === '/messaging/unread-count' && !mine) return send(res, 200, { total: 0 })
  if (req.method === 'GET' && path === '/property/favorites/ids') return send(res, 200, { property_ids: favorites.get(account.id).map(f => f.id), unit_ids: [] })
  if (req.method === 'GET' && path === '/property/favorites/my') {
    return send(res, 200, favorites.get(account.id).map(f => ({ id: `fav-${f.id}`, property_id: f.id, unit_id: null, created_at: f.at, property: LISTINGS.find(p => p.id === f.id) ?? null, unit: null })))
  }
  if (req.method === 'POST' && path === '/property/favorites/toggle') {
    const list = favorites.get(account.id)
    const i = list.findIndex(f => f.id === body.property_id)
    if (i >= 0) list.splice(i, 1)
    else if (LISTINGS.some(p => p.id === body.property_id)) list.push({ id: body.property_id, at: new Date().toISOString() })
    return send(res, 200, { favorited: i < 0 })
  }
  /* Profil en lignes (F8) : nom, champs chiffrés (seul le masque revient), budget, zones, mot de passe, notifications. */
  if (req.method === 'GET' && path === '/profile/me') return send(res, 200, profiles.get(account.id))
  if (req.method === 'PATCH' && path === '/profile/me') {
    const p = profiles.get(account.id)
    for (const k of ['full_name', 'profession', 'emergency_contact', 'company', 'ifu', 'rccm']) if (k in body) p[`${k}_masked`] = body[k] ? MASK : null
    if ('preferred_zones' in body) p.preferred_zones = body.preferred_zones?.length ? body.preferred_zones : null
    for (const k of ['budget_min', 'budget_max']) if (k in body) p[k] = body[k] ? String(body[k]) : null
    return send(res, 200, { id: p.id, kyc_status: p.kyc_status, message: 'Profil mis à jour.' })
  }
  if (req.method === 'POST' && path === '/user/update') {
    Object.assign(account, { first_name: body.first_name ?? account.first_name, last_name: body.last_name ?? account.last_name })
    return send(res, 200, { first_name: account.first_name, last_name: account.last_name })
  }
  if (req.method === 'POST' && path === '/auth/password') {
    const created = !account.has_password
    account.has_password = true
    return send(res, 200, { message: 'Mot de passe enregistré.', ...(created ? { recovery_codes: ['K7QM-2RTX', 'P4ZD-9WLC', 'B8NV-3HJE', 'T2XF-6YKA'] } : {}) })
  }
  if (req.method === 'DELETE' && path === '/user/delete') {
    const active = leases.some(l => l.tenant_id === account.id && l.status === 'active')
    return send(res, 200, active ? { status: 'blocked', message: 'Suppression impossible.', blocking_reason: 'Un bail est encore actif.' } : { status: 'blocked', message: 'Suppression désactivée sur la maquette.', blocking_reason: 'La suppression est désactivée sur l’API factice.' })
  }
  if (req.method === 'GET' && path === '/settings/me/notifications') return send(res, 200, notifPrefs.get(account.id))
  const notifMatch = /^\/settings\/me\/notifications\/(email|sms|push)$/.exec(path)
  if (req.method === 'PATCH' && notifMatch) {
    notifPrefs.get(account.id)[notifMatch[1]] = !!body.is_enabled
    return send(res, 200, { success: true })
  }
  if (path === '/messaging/unread-count') return send(res, 200, { total: 3 })
  if (path === '/notifications') return send(res, 200, [])
  // Listes vides pour le reste du tableau de bord locataire : sans elles, la page affichait « Une partie de la page n'a pas pu se charger ».
  // Liste d'attente du locataire de test : un logement libéré (prévenu), un autre encore occupé.
  if (req.method === 'GET' && path === '/units/waitlist/mine' && mine) {
    return send(res, 200, [
      { id: 'wait-1', unit_id: 'unit-7', message: '', notified_at: at(-1, 8), created_at: at(-12, 10), unit: { id: 'unit-7', name: 'Studio vue mer', price: '20000', unit_status: 'available', property_id: 'prop-7' } },
      { id: 'wait-2', unit_id: 'unit-8', message: '', notified_at: null, created_at: at(-5, 17), unit: { id: 'unit-8', name: 'Duplex Haie Vive', price: '120000', unit_status: 'occupied', property_id: 'prop-1' } }
    ])
  }
  if (req.method === 'GET' && (path === '/units/waitlist/mine' || path === '/kyc/documents/mine' || path === '/team/memberships')) return send(res, 200, [])

  console.log(`  404 ${req.method} ${path}`)
  console.log('  → route non simulée (404)')
  return send(res, 404, { message: `Mock : route non simulée (${req.method} ${path}).` })
}).listen(PORT, () => console.log(`API factice sur http://localhost:${PORT}${BASE} — comptes : ${seed.accounts.map(a => a.email).join(', ')}`))
