import { describe, expect, it } from 'vitest'
import { buildArtisanTodos, buildOwnerTodos, shortName, verificationTodo } from '../app/utils/homeTodos'

const now = new Date('2026-12-22T10:00:00')
type Src = Parameters<typeof buildOwnerTodos>[0]
const src = (p: Record<string, unknown[]>) => ({ alerts: [], requests: [], visits: [], signals: [], ...p }) as unknown as Src

describe('verificationTodo', () => {
  it('rien à faire une fois vérifié ou pendant l\'examen', () => {
    expect(verificationTodo('verified', 'pro')).toBeNull()
    expect(verificationTodo('review', 'pro')).toBeNull()
  })
  it('seul le refus passe en rouge', () => {
    expect(verificationTodo('todo', 'locataire')?.late).toBeUndefined()
    expect(verificationTodo('rejected', 'locataire')?.late).toBe(true)
  })
})

describe('shortName', () => {
  it('prénom et initiale, sans inventer un nom absent', () => {
    expect(shortName({ first_name: 'Mariam', last_name: 'sossa' })).toBe('Mariam S.')
    expect(shortName({ first_name: 'Mariam' })).toBe('Mariam')
    expect(shortName(null)).toBeNull()
  })
})

describe('buildOwnerTodos', () => {
  const overdue = { type: 'overdue', severity: 'danger', message: 'Impayé depuis +5j : Villa Akpakpa (12/2026)', metadata: { amount: 90000, due_date: '2026-12-05' } }
  const signal = (id: string, priority: string, status = 'open') => ({ id, status, priority, title: `Fuite ${id}`, created_at: '2026-12-20', unit: { name: 'Studio' } })
  const request = { id: 'r1', status: 'pending', created_at: '2026-12-20', tenant: { first_name: 'Mariam', last_name: 'Sossa' }, unit: { name: 'Studio' } }

  it('retard, urgence, candidature, puis le reste', () => {
    const todos = buildOwnerTodos(src({
      alerts: [{ type: 'lease_expiring', severity: 'warning', message: 'Bail bientôt fini' }, overdue],
      requests: [request],
      signals: [signal('a', 'normal'), signal('b', 'urgent')]
    }), now)
    expect(todos.map(t => t.key)).toEqual(['alert-1', 'signal-b', 'request-r1', 'signal-a', 'alert-0'])
    expect(todos.filter(t => t.late)).toHaveLength(1)
    expect(todos[0]!.hint).toContain('Villa Akpakpa')
    expect(todos[0]).not.toHaveProperty('urgent')
  })
  it('ignore ce qui est déjà traité et les alertes qui répètent les listes', () => {
    expect(buildOwnerTodos(src({
      alerts: [{ type: 'visit_pending', severity: 'warning', message: 'Visite sans réponse' }],
      requests: [{ ...request, status: 'accepted' }],
      signals: [signal('a', 'normal', 'resolved')]
    }), now)).toEqual([])
  })
})

describe('buildArtisanTodos', () => {
  it('sans demande, rien à faire', () => {
    expect(buildArtisanTodos([])).toEqual([])
  })
})
