import { describe, expect, it } from 'vitest'
import { addZone, budgetPayload, budgetValue, NOT_SET, rowAction, secretPayload, secretValue, sectionFromTab, VERIFICATION_ACTION, zonesValue } from '../app/utils/accountSettings'

describe('rowAction', () => {
  it('propose «\u00a0Modifier\u00a0» quand la valeur existe, «\u00a0Ajouter\u00a0» sinon', () => {
    expect(rowAction(true)).toBe('Modifier')
    expect(rowAction(false)).toBe('Ajouter')
  })
})

describe('secretValue', () => {
  it('ne réaffiche jamais le masque, seulement «\u00a0Renseigné\u00a0»', () => {
    expect(secretValue('********')).toBe('Renseigné')
    expect(secretValue(null)).toBe(NOT_SET)
    expect(secretValue('')).toBe(NOT_SET)
  })
})

describe('budgetValue', () => {
  it('écrit le budget en une phrase', () => {
    expect(budgetValue('40000', '90000')).toBe('De 40 000 F à 90 000 F par mois')
    expect(budgetValue(null, '90000')).toBe("Jusqu'à 90 000 F par mois")
    expect(budgetValue('40000', '')).toBe('À partir de 40 000 F par mois')
    expect(budgetValue(null, null)).toBe(NOT_SET)
  })
})

describe('zonesValue', () => {
  it('montre trois zones, puis le nombre restant', () => {
    expect(zonesValue(['Fidjrossè'])).toBe('Fidjrossè')
    expect(zonesValue(['A', 'B', 'C', 'D'])).toBe('A, B, C et 1 autre')
    expect(zonesValue(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C et 2 autres')
  })
  it('dit «\u00a0Non renseigné\u00a0» sans zone', () => {
    expect(zonesValue(null)).toBe(NOT_SET)
    expect(zonesValue(['  '])).toBe(NOT_SET)
  })
})

describe('VERIFICATION_ACTION', () => {
  it('invite à vérifier ou à recommencer quand il le faut', () => {
    expect(VERIFICATION_ACTION.todo).toBe('Vérifier')
    expect(VERIFICATION_ACTION.rejected).toBe('Recommencer')
    expect(VERIFICATION_ACTION.verified).toBe('Voir')
  })
})

describe('secretPayload', () => {
  it('envoie la valeur tapée, sans espaces autour', () => {
    expect(secretPayload('profession', '  Commerçante ', false)).toEqual({ profession: 'Commerçante' })
  })
  it('efface avec une chaîne vide', () => {
    expect(secretPayload('full_name', 'ignoré', true)).toEqual({ full_name: '' })
  })
  it("n'envoie rien quand rien n'est tapé", () => {
    expect(secretPayload('emergency_contact', '   ', false)).toBeNull()
  })
})

describe('budgetPayload', () => {
  const saved = { budget_min: '40000', budget_max: '90000' }
  it('refuse un minimum au-dessus du maximum', () => {
    expect(budgetPayload('100000', '90000', saved)).toEqual({ error: 'Le budget minimum dépasse le budget maximum.' })
  })
  it("n'envoie que ce qui change", () => {
    expect(budgetPayload('40000', '120000', saved)).toEqual({ payload: { budget_max: '120000' } })
    expect(budgetPayload('40000', '90000', saved)).toEqual({ payload: null })
  })
  it('efface un budget vidé', () => {
    expect(budgetPayload('', '90000', saved)).toEqual({ payload: { budget_min: '' } })
  })
  it("ignore un champ vide qui n'était pas enregistré", () => {
    expect(budgetPayload('', '70000', { budget_min: null, budget_max: null })).toEqual({ payload: { budget_max: '70000' } })
  })
})

describe('addZone', () => {
  it('ajoute une zone sans doublon', () => {
    expect(addZone(['Akpakpa'], ' Fidjrossè ')).toEqual(['Akpakpa', 'Fidjrossè'])
    expect(addZone(['Akpakpa'], 'akpakpa')).toEqual(['Akpakpa'])
    expect(addZone(['Akpakpa'], '  ')).toEqual(['Akpakpa'])
  })
})

describe('sectionFromTab', () => {
  it('fait suivre les anciens liens à onglets', () => {
    expect(sectionFromTab('securite')).toBe('securite')
    expect(sectionFromTab('notifs')).toBe('notifications')
    expect(sectionFromTab('infos')).toBe('infos')
    expect(sectionFromTab(undefined)).toBeNull()
    expect(sectionFromTab('autre')).toBeNull()
  })
})
