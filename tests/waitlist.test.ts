import { describe, expect, it } from 'vitest'
import { takenUnitLabel, waitlistFreed, waitlistPending } from '../app/utils/waitlist'

describe('liste d\'attente', () => {
  it('une inscription ne sert qu\'une fois : après le message, il faut se réinscrire', () => {
    expect(waitlistPending(null)).toBe(false)
    expect(waitlistPending({ notified_at: null })).toBe(true)
    expect(waitlistPending({ notified_at: '2026-12-08T09:00:00' })).toBe(false)
  })
  it('« de nouveau libre » seulement si prévenu et toujours libre', () => {
    expect(waitlistFreed({ notified_at: '2026-12-08T09:00:00', unit: { unit_status: 'available' } })).toBe(true)
    expect(waitlistFreed({ notified_at: '2026-12-08T09:00:00', unit: { unit_status: 'occupied' } })).toBe(false)
    expect(waitlistFreed({ notified_at: null, unit: { unit_status: 'available' } })).toBe(false)
    expect(waitlistFreed({ notified_at: '2026-12-08T09:00:00', unit: null })).toBe(false)
  })
  it('dit pourquoi le logement n\'est pas libre', () => {
    expect(takenUnitLabel('occupied')).toBe('Ce logement est déjà loué.')
    expect(takenUnitLabel('notice_given')).toContain('pas encore libre')
  })
})
