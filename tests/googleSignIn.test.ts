import { describe, expect, it } from 'vitest'
import { googleErrorText, googleSignInAvailable, splitDisplayName } from '../app/utils/googleSignIn'

describe('connexion avec Google', () => {
  it('reste masquée tant que la configuration Firebase est incomplète', () => {
    expect(googleSignInAvailable({})).toBe(false)
    expect(googleSignInAvailable({ apiKey: 'k', authDomain: 'x.firebaseapp.com', projectId: ' ' })).toBe(false)
    expect(googleSignInAvailable({ apiKey: 'k', authDomain: 'x.firebaseapp.com', projectId: 'x' })).toBe(true)
  })

  it('ne signale pas une fenêtre Google simplement fermée', () => {
    expect(googleErrorText('auth/popup-closed-by-user')).toBeNull()
    expect(googleErrorText('auth/cancelled-popup-request')).toBeNull()
    expect(googleErrorText('auth/popup-blocked')).toContain('bloqué')
    expect(googleErrorText(undefined)).toContain('adresse email')
  })

  it('pré-remplit prénom et nom à partir du nom Google', () => {
    expect(splitDisplayName('Sèdjro Aholou')).toEqual({ firstName: 'Sèdjro', lastName: 'Aholou' })
    expect(splitDisplayName('Awa Marie  Houngbo')).toEqual({ firstName: 'Awa', lastName: 'Marie Houngbo' })
    expect(splitDisplayName(null)).toEqual({ firstName: '', lastName: '' })
  })
})
