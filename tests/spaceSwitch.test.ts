import { describe, expect, it } from 'vitest'
import {
  autoSwitchNotice,
  isOwnerRole,
  menuSwitchRoles,
  ownerRoleOf,
  ownerSegmentLabel,
  spaceName,
  spaceToggleAction
} from '../app/utils/spaceSwitch'

describe('spaceName — un seul vocabulaire visible', () => {
  it('nomme chaque espace, sans «\u00a0pro\u00a0» ni «\u00a0Mon espace\u00a0»', () => {
    expect(spaceName('tenant')).toBe('Espace locataire')
    expect(spaceName('landlord')).toBe('Espace propriétaire')
    expect(spaceName('artisan')).toBe('Espace artisan')
    expect(spaceName('admin')).toBe('Administration')
  })
  it('garde le nom du rôle pour un compte agence ou agent créé par l\'admin', () => {
    expect(spaceName('agency')).toBe('Espace agence')
    expect(spaceName('agent')).toBe('Espace agent')
  })
})

describe('ownerRoleOf / ownerSegmentLabel — segment propriétaire de l\'interrupteur', () => {
  it('reconnaît les rôles de l\'espace propriétaire', () => {
    expect(isOwnerRole('landlord')).toBe(true)
    expect(isOwnerRole('agency')).toBe(true)
    expect(isOwnerRole('agent')).toBe(true)
    expect(isOwnerRole('tenant')).toBe(false)
    expect(isOwnerRole('artisan')).toBe(false)
    expect(isOwnerRole(undefined)).toBe(false)
  })
  it('préfère le rôle actif, sinon propriétaire, puis agence, puis agent', () => {
    expect(ownerRoleOf(['tenant', 'landlord', 'agency'], 'agency')).toBe('agency')
    expect(ownerRoleOf(['tenant', 'agency', 'landlord'], 'tenant')).toBe('landlord')
    expect(ownerRoleOf(['tenant', 'agent'], 'tenant')).toBe('agent')
  })
  it('aucun rôle propriétaire : null (compte seulement locataire)', () => {
    expect(ownerRoleOf(['tenant'], 'tenant')).toBeNull()
    expect(ownerRoleOf([], undefined)).toBeNull()
  })
  it('«\u00a0Propriétaire\u00a0» par défaut, le nom du rôle pour une agence', () => {
    expect(ownerSegmentLabel(['tenant'], 'tenant')).toBe('Propriétaire')
    expect(ownerSegmentLabel(['tenant', 'landlord'], 'tenant')).toBe('Propriétaire')
    expect(ownerSegmentLabel(['agency'], 'agency')).toBe('Agence')
    expect(ownerSegmentLabel(['tenant', 'agent'], 'tenant')).toBe('Agent')
  })
})

describe('spaceToggleAction — clic sur un segment', () => {
  it('le segment de l\'espace courant ne fait rien', () => {
    expect(spaceToggleAction('pro', 'pro', ['tenant', 'landlord'], 'landlord')).toEqual({ kind: 'none' })
    expect(spaceToggleAction('locataire', 'locataire', ['tenant'], 'tenant')).toEqual({ kind: 'none' })
  })
  it('locataire qui a déjà le rôle propriétaire : bascule puis espace propriétaire', () => {
    expect(spaceToggleAction('pro', 'locataire', ['tenant', 'landlord'], 'tenant')).toEqual({ kind: 'switch', role: 'landlord', path: '/pro' })
  })
  it('compte seulement locataire : la fenêtre «\u00a0Mettre un bien en location\u00a0», jamais un ajout de rôle silencieux', () => {
    expect(spaceToggleAction('pro', 'locataire', ['tenant'], 'tenant')).toEqual({ kind: 'offer' })
  })
  it('propriétaire actif qui consulte l\'espace locataire : simple navigation vers son espace', () => {
    expect(spaceToggleAction('pro', 'locataire', ['tenant', 'landlord'], 'landlord')).toEqual({ kind: 'go', path: '/pro' })
  })
  it('depuis l\'espace propriétaire : bascule vers le rôle locataire', () => {
    expect(spaceToggleAction('locataire', 'pro', ['tenant', 'landlord'], 'landlord')).toEqual({ kind: 'switch', role: 'tenant', path: '/locataire' })
    expect(spaceToggleAction('locataire', 'pro', ['tenant', 'agency'], 'agency')).toEqual({ kind: 'switch', role: 'tenant', path: '/locataire' })
  })
  it('compte sans rôle locataire (agence créée par l\'admin) : l\'espace locataire est ouvert à tous, sans bascule', () => {
    expect(spaceToggleAction('locataire', 'pro', ['agency'], 'agency')).toEqual({ kind: 'go', path: '/locataire' })
  })
  it('rôle locataire déjà actif : pas d\'appel inutile à l\'API', () => {
    expect(spaceToggleAction('locataire', 'pro', ['tenant', 'landlord'], 'tenant')).toEqual({ kind: 'go', path: '/locataire' })
  })
})

describe('menuSwitchRoles — menu «\u00a0Compte\u00a0» des espaces', () => {
  const roles = ['tenant', 'landlord', 'artisan'] as const
  it('avec l\'interrupteur : ne garde que les autres espaces (artisan)', () => {
    expect(menuSwitchRoles([...roles], 'landlord', true)).toEqual(['artisan'])
    expect(menuSwitchRoles([...roles], 'tenant', true)).toEqual(['artisan'])
    expect(menuSwitchRoles(['tenant', 'landlord'], 'tenant', true)).toEqual([])
  })
  it('sans l\'interrupteur (espace artisan) : tous les autres rôles, comme avant', () => {
    expect(menuSwitchRoles([...roles], 'artisan', false)).toEqual(['tenant', 'landlord'])
  })
  it('n\'invente rien quand les rôles ne sont pas encore lus', () => {
    expect(menuSwitchRoles([], 'tenant', true)).toEqual([])
  })
})

describe('autoSwitchNotice — bascule automatique annoncée', () => {
  it('dit dans quel espace on est arrivé', () => {
    expect(autoSwitchNotice('landlord')).toBe('Vous êtes dans votre espace propriétaire')
    expect(autoSwitchNotice('tenant')).toBe('Vous êtes dans votre espace locataire')
    expect(autoSwitchNotice('agency')).toBe('Vous êtes dans votre espace agence')
  })
  it('rien pour l\'espace artisan, qui ne change pas', () => {
    expect(autoSwitchNotice('artisan')).toBeNull()
    expect(autoSwitchNotice('admin')).toBeNull()
  })
})
