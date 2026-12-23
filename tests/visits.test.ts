import { describe, expect, it } from 'vitest'
import { canComplete, sortVisits, validateVisitSlot, visitBucket, visitDate, visitExpired, visitIsCurrent, visitMoved, visitState, visitTimeSlots } from '../app/utils/visits'

const now = new Date('2026-09-27T10:00:00')
const v = (status: string, requested: string, confirmed: string | null = null) => ({ status: status as never, requested_at: requested, confirmed_at: confirmed })

describe('visitDate / visitMoved — l\'horaire du propriétaire fait foi', () => {
  it('replanifiée : on affiche la nouvelle date, pas celle demandée (bug des deux espaces)', () => {
    const x = v('confirmed', '2026-09-29T09:00:00.000Z', '2026-10-04T16:00:00.000Z')
    expect(visitDate(x)).toBe('2026-10-04T16:00:00.000Z')
    expect(visitMoved(x)).toBe(true)
  })
  it('confirmée au même horaire : pas de changement signalé', () => {
    expect(visitMoved(v('confirmed', '2026-09-29T09:00:00.000Z', '2026-09-29T09:00:00.000Z'))).toBe(false)
    expect(visitMoved(v('pending', '2026-09-29T09:00:00.000Z'))).toBe(false)
  })
})

describe('visitBucket', () => {
  it('range selon statut ET date', () => {
    expect(visitBucket(v('pending', '2026-09-30T09:00:00'), now)).toBe('todo')
    expect(visitBucket(v('confirmed', '2026-09-30T09:00:00'), now)).toBe('upcoming')
    expect(visitBucket(v('confirmed', '2026-09-20T09:00:00'), now)).toBe('to_close')
    expect(visitBucket(v('pending', '2026-09-20T09:00:00'), now)).toBe('history')
    expect(visitBucket(v('rejected', '2026-09-30T09:00:00'), now)).toBe('history')
  })
  it('utilise la date replanifiée', () => {
    expect(visitBucket(v('confirmed', '2026-09-20T09:00:00', '2026-10-02T09:00:00'), now)).toBe('upcoming')
  })
  it('visitExpired : en attente et dépassée', () => {
    expect(visitExpired(v('pending', '2026-09-20T09:00:00'), now)).toBe(true)
    expect(visitExpired(v('pending', '2026-09-30T09:00:00'), now)).toBe(false)
  })
})

describe('canComplete — pas avant la visite (l\'API l\'accepte 8 jours avant)', () => {
  it('seulement confirmée et passée', () => {
    expect(canComplete(v('confirmed', '2026-09-30T09:00:00'), now)).toBe(false)
    expect(canComplete(v('confirmed', '2026-09-26T09:00:00'), now)).toBe(true)
    expect(canComplete(v('pending', '2026-09-26T09:00:00'), now)).toBe(false)
  })
})

describe('validateVisitSlot', () => {
  it('exige date et heure', () => {
    expect(validateVisitSlot('', '10:00', now)).toMatch(/Choisissez/)
  })
  it('7 h – 20 h seulement (l\'API accepte 3 h du matin)', () => {
    expect(validateVisitSlot('2026-09-30', '03:00', now)).toMatch(/entre 7 h et 20 h/)
    expect(validateVisitSlot('2026-09-30', '20:30', now)).toMatch(/entre 7 h et 20 h/)
    expect(validateVisitSlot('2026-09-30', '20:00', now)).toBeNull()
  })
  it('au moins 2 h à l\'avance, jamais dans le passé', () => {
    expect(validateVisitSlot('2026-09-27', '11:00', now)).toMatch(/2 heures/)
    expect(validateVisitSlot('2025-01-01', '10:00', now)).toMatch(/2 heures/)
    expect(validateVisitSlot('2026-09-27', '13:00', now)).toBeNull()
  })
  it('créneaux de 30 min de 7 h à 20 h', () => {
    const s = visitTimeSlots()
    expect(s[0]).toBe('07:00')
    expect(s.at(-1)).toBe('20:00')
    expect(s).toHaveLength(27)
  })
})

describe('visitState — où en est la visite, selon qui regarde', () => {
  const future = '2026-09-30T10:00:00'
  const past = '2026-09-20T10:00:00'
  const by = (who: string) => ({ ...v('cancelled', future), tenant_id: 't', cancelled_by: who })
  it('à confirmer, confirmée, passée', () => {
    expect(visitState(v('pending', future), 'landlord', now)).toEqual({ text: 'À confirmer', tone: 'warn' })
    expect(visitState(v('pending', future), 'tenant', now).text).toBe('Attend le propriétaire')
    expect(visitState(v('confirmed', future), 'tenant', now)).toEqual({ text: 'Confirmée', tone: 'ok' })
    expect(visitState(v('confirmed', past), 'landlord', now).tone).toBe('warn')
    expect(visitState(v('confirmed', past), 'tenant', now).text).toBe('Passée')
  })
  it('sans réponse : dépassée, ou déjà close par l\'API (`expired`)', () => {
    expect(visitState(v('pending', past), 'tenant', now).text).toBe('Restée sans réponse')
    expect(visitState(v('expired', past), 'landlord', now).text).toBe('Restée sans réponse')
    expect(visitBucket(v('expired', past), now)).toBe('history')
  })
  it('annulée : dit par qui', () => {
    expect(visitState(by('t'), 'tenant', now).text).toBe('Annulée par vous')
    expect(visitState(by('t'), 'landlord', now).text).toBe('Annulée par le candidat')
    expect(visitState(by('l'), 'landlord', now).text).toBe('Annulée par vous')
    expect(visitState(by('l'), 'tenant', now).text).toBe('Annulée par le propriétaire')
    expect(visitState(v('cancelled', future), 'tenant', now).text).toBe('Annulée')
  })
})

describe('sortVisits', () => {
  const list = [v('confirmed', '2026-09-28T10:00:00'), v('confirmed', '2026-09-25T10:00:00'), v('pending', '2026-10-02T10:00:00'), v('pending', '2026-09-29T10:00:00')]
  it('propriétaire : à confirmer, à clôturer, puis à venir', () => {
    expect(sortVisits(list, 'landlord', now)).toEqual([list[3], list[2], list[1], list[0]])
    expect(visitIsCurrent(list[1]!, 'landlord', now)).toBe(true)
  })
  it('locataire : la plus proche d\'abord, une visite passée n\'est plus en cours', () => {
    const current = list.filter(x => visitIsCurrent(x, 'tenant', now))
    expect(sortVisits(current, 'tenant', now)).toEqual([list[0], list[3], list[2]])
  })
  it('historique : la plus récente d\'abord', () => {
    const old = [v('completed', '2026-09-01T10:00:00'), v('completed', '2026-09-10T10:00:00')]
    expect(sortVisits(old, 'landlord', now)).toEqual([old[1], old[0]])
  })
})
