import { describe, expect, it } from 'vitest'
import { alertSeverity, severityCountLabel } from '../app/utils/proAlerts'

describe('gravité des alertes du propriétaire', () => {
  it('lit `warning` (valeur de l\'API) comme « à surveiller »', () => {
    expect(alertSeverity('warning')).toBe('warn')
    expect(alertSeverity('danger')).toBe('danger')
    expect(severityCountLabel('warning', 3)).toBe('3 à surveiller')
  })
})
