import { describe, expect, it } from 'vitest'
import { agentChanges, expiryLabel, groupPermissions, inviteLink, inviteOutcome, mandatorName, agentName, memberName, memberPayload, propertiesOfAgent, roleLabel, sameKeys, sortMandates, validateInvite } from '../app/utils/team'
import type { Mandate, MyTeam } from '../app/types/team'

const team: MyTeam = {
  team: { id: 't', name: 'Agence QA', owner_id: 'o', created_at: '2026-09-27' },
  members: [{ id: 'm', user_id: 'u', first_name: null, last_name: null, email: 'tenant@example.com', avatar_url: null, role_preset: 'observateur', custom_preset_name: null, permissions: [], status: 'pending', joined_at: null, properties: [] }],
  invitations: [{ id: 'i', email: 'qa-membre@example.com', role_preset: 'gestionnaire', custom_preset_name: null, permissions: [], property_ids: [], status: 'pending', expires_at: '2026-10-04T23:02:10Z' }]
}
const ok = { email: 'nouveau@example.com', preset: 'gestionnaire', customPresetId: '', permissions: ['team:leases:create'], propertyIds: ['p1'] }

describe('registre des permissions', () => {
  it('groupe par catégorie dans l\'ordre de l\'API', () => {
    const g = groupPermissions([
      { key: 'a', label: 'Voir les biens', category: 'Biens' },
      { key: 'b', label: 'Créer des baux', category: 'Baux' },
      { key: 'c', label: 'Modifier les biens', category: 'Biens' }
    ])
    expect(g.map(x => [x.category, x.items.length])).toEqual([['Biens', 2], ['Baux', 1]])
  })
  it('libellé du poste : nommé, personnalisé, ou preset du registre', () => {
    const reg = { permissions: [], presets: { gestionnaire: { label: 'Gestionnaire', permissions: [] } } }
    expect(roleLabel(reg, 'gestionnaire')).toBe('Gestionnaire')
    expect(roleLabel(reg, 'custom', 'Gardien')).toBe('Gardien')
    expect(roleLabel(reg, 'custom')).toBe('Poste personnalisé')
    // Repassé sur un poste standard : l'API garde l'ancien poste nommé, il ne doit plus s'afficher.
    expect(roleLabel(reg, 'gestionnaire', 'Gardien')).toBe('Gestionnaire')
    expect(memberName(team.members[0]!)).toBe('tenant@example.com')
  })
})

describe('invitation', () => {
  it('contrôles avant envoi (l\'API répond «\u00a0Données invalides\u00a0» sans préciser)', () => {
    expect(validateInvite(ok, team)).toBeNull()
    expect(validateInvite({ ...ok, email: 'pas-un-email' }, team)).toMatch(/e-mail/)
    expect(validateInvite({ ...ok, preset: '' }, team)).toMatch(/poste/)
    expect(validateInvite({ ...ok, permissions: [] }, team)).toMatch(/permission/)
    expect(validateInvite({ ...ok, propertyIds: [] }, team)).toMatch(/bien/)
    expect(validateInvite({ ...ok, email: 'QA-membre@example.com' }, team)).toMatch(/déjà une invitation/)
    expect(validateInvite({ ...ok, email: 'tenant@example.com' }, team)).toMatch(/déjà partie/)
  })
  it('après un 500 : ce qui a vraiment été enregistré (#4)', () => {
    expect(inviteOutcome(team, 'qa-membre@example.com')).toBe('invitation')
    expect(inviteOutcome(team, 'tenant@example.com')).toBe('member')
    expect(inviteOutcome(team, 'autre@example.com')).toBe('missing')
  })
  it('lien d\'invitation et échéance', () => {
    expect(inviteLink('https://im-hazel.vercel.app/', 'abc')).toBe('https://im-hazel.vercel.app/invite/abc')
    const now = new Date('2026-09-28T10:00:00Z')
    expect(expiryLabel('2026-10-04T23:02:10Z', now)).toEqual({ text: 'expire dans 7 jours', expired: false })
    expect(expiryLabel('2026-09-27T10:00:00Z', now)).toEqual({ text: 'expirée', expired: true })
  })
})

describe('accès d\'un membre : seulement ce qui change', () => {
  const registry = { presets: { gestionnaire: { label: 'Gestionnaire', permissions: ['a', 'b', 'nouvelle'] } } }
  const form = { preset: 'gestionnaire', permissions: ['a', 'b'], propertyIds: ['p1', 'p2'] }
  it('changer les biens ne redonne pas les permissions ajoutées depuis au poste', () => {
    expect(memberPayload(form, registry, { access: false, properties: true })).toEqual({ property_ids: ['p1', 'p2'] })
  })
  it('envoie le poste s\'il est tel quel, sinon la liste des permissions', () => {
    expect(memberPayload({ ...form, permissions: ['nouvelle', 'b', 'a'] }, registry, { access: true, properties: false })).toEqual({ role_preset: 'gestionnaire' })
    expect(memberPayload(form, registry, { access: true, properties: false })).toEqual({ permissions: ['a', 'b'] })
  })
  it('compare deux listes sans tenir compte de l\'ordre', () => {
    expect(sameKeys(['a', 'b'], ['b', 'a'])).toBe(true)
    expect(sameKeys(['a'], ['a', 'b'])).toBe(false)
  })
})

describe('mandats', () => {
  const base: Mandate = { id: 'm', agent_id: 'a', mandator_type: 'landlord', landlord_id: 'l', agency_id: null, status: 'active', created_at: '', updated_at: '' }
  it('noms avec repli quand l\'API ne renvoie ni nom ni e-mail (constaté en live)', () => {
    expect(mandatorName({ ...base, landlord: { id: 'l', first_name: null, last_name: null } })).toBe('Un propriétaire (nom non renseigné)')
    expect(mandatorName({ ...base, mandator_type: 'agency', agency: { id: 'g', first_name: 'Awa', last_name: null, company_name: 'Ekaaro Plus' } })).toBe('Ekaaro Plus')
    expect(agentName({ ...base, agent: { id: 'a', first_name: 'Agathe', last_name: 'Agent', email: 'x@y.z' } })).toBe('Agathe Agent')
    expect(agentName({ ...base, agent: { id: 'a', first_name: null, last_name: null, email: 'x@y.z' } })).toBe('x@y.z')
  })
  it('biens où l\'agent est désigné', () => {
    expect(propertiesOfAgent([{ id: '1', name: 'A', agent_id: 'a' }, { id: '2', name: 'B', agent_id: null }], 'a').map(p => p.id)).toEqual(['1'])
  })
  it('ne renvoie que les biens dont l\'agent change', () => {
    const list = [{ id: '1', name: 'A', agent_id: 'a' }, { id: '2', name: 'B', agent_id: null }, { id: '3', name: 'C', agent_id: 'autre' }, { id: '4', name: 'D', agent_id: 'a' }]
    expect(agentChanges(list, 'a', ['1', '4'])).toEqual([])
    expect(agentChanges(list, 'a', ['1', '3'])).toEqual([{ id: '3', name: 'C', agentId: 'a' }, { id: '4', name: 'D', agentId: null }])
  })
  it('range les mandats : à traiter, actifs, puis clos', () => {
    const of = (id: string, status: Mandate['status']): Mandate => ({ ...base, id, status })
    expect(sortMandates([of('1', 'revoked'), of('2', 'active'), of('3', 'pending'), of('4', 'active')]).map(m => m.id)).toEqual(['3', '2', '4', '1'])
  })
})
