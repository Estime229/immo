import { describe, expect, it } from 'vitest'
import { editDistance, suggestEmail } from '../app/utils/emailSuggest'

describe('suggestEmail', () => {
  it('corrige les fautes de frappe courantes dans le domaine', () => {
    expect(suggestEmail('koffi@gmial.com')).toBe('koffi@gmail.com')
    expect(suggestEmail('koffi@gmail.con')).toBe('koffi@gmail.com')
    expect(suggestEmail('koffi@gmailcom')).toBe('koffi@gmail.com')
    expect(suggestEmail('koffi@gmal.com')).toBe('koffi@gmail.com')
    expect(suggestEmail('awa@yaho.fr')).toBe('awa@yahoo.fr')
    expect(suggestEmail('awa@hotmial.com')).toBe('awa@hotmail.com')
  })

  it('garde la partie avant l\'arobase, en minuscules et sans espaces autour', () => {
    expect(suggestEmail('  Koffi.Dossou@Gmial.com ')).toBe('koffi.dossou@gmail.com')
  })

  it('ne propose rien pour un domaine juste ou une adresse d\'entreprise', () => {
    expect(suggestEmail('koffi@gmail.com')).toBeNull()
    expect(suggestEmail('awa@yahoo.fr')).toBeNull()
    expect(suggestEmail('contact@ekaaro.bj')).toBeNull()
    expect(suggestEmail('agent@immoplus.com')).toBeNull()
    expect(suggestEmail('test@gmx.com')).toBeNull()
  })

  it('ne propose rien sans domaine', () => {
    expect(suggestEmail('koffi')).toBeNull()
    expect(suggestEmail('koffi@')).toBeNull()
    expect(suggestEmail('@gmail.com')).toBeNull()
  })

  it('compte l\'inversion de deux lettres voisines comme une seule faute', () => {
    expect(editDistance('gmial', 'gmail')).toBe(1)
    expect(editDistance('abc', 'abc')).toBe(0)
    expect(editDistance('', 'abc')).toBe(3)
  })
})
