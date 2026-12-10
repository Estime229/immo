import { describe, expect, it } from 'vitest'
import { hintForPath, PAGE_HINTS, sentenceCount } from '../app/utils/guideHints'

describe('conseils de page', () => {
  it('tiennent en deux phrases courtes au plus', () => {
    for (const [path, hint] of Object.entries(PAGE_HINTS)) {
      expect(sentenceCount(hint.text), path).toBeLessThanOrEqual(2)
      expect(hint.text.length, path).toBeLessThanOrEqual(170)
    }
  })
  it('ne parlent pas le langage du code', () => {
    for (const [path, hint] of Object.entries(PAGE_HINTS)) {
      expect(hint.text, path).not.toMatch(/\b(wallet|KYC|EDL|OTP|séquestre|tirelire)\b/i)
    }
  })
})

describe('hintForPath', () => {
  it('trouve le conseil exact et rend sa clé', () => {
    expect(hintForPath('/locataire/bail')).toMatchObject({ key: '/locataire/bail' })
    expect(hintForPath('/locataire/bail/')?.key).toBe('/locataire/bail')
  })
  it('reprend celui de la rubrique parente', () => {
    expect(hintForPath('/pro/baux/123')?.key).toBe('/pro/baux')
    expect(hintForPath('/pro/baux/nouveau')?.key).toBe('/pro/baux')
  })
  it('préfère la correspondance la plus précise', () => {
    expect(hintForPath('/pro/biens/ajouter')?.key).toBe('/pro/biens/ajouter')
  })
  it("n'affiche rien sur une page sans conseil", () => {
    expect(hintForPath('/locataire')).toBeNull()
    expect(hintForPath('/pro/messages')).toBeNull()
    expect(hintForPath('/')).toBeNull()
  })
})

describe('sentenceCount', () => {
  it('compte les phrases, points de suspension et guillemets compris', () => {
    expect(sentenceCount('Une phrase.')).toBe(1)
    expect(sentenceCount('Une. Deux ! Trois ?')).toBe(3)
    expect(sentenceCount('Appuyez sur «\u00a0Payer\u00a0» : c’est tout. Ensuite… rien.')).toBe(3)
  })
})
