import { describe, expect, it } from 'vitest'
import { caretAfterDigits, formatMoneyInput, moneyDigits } from '../app/utils/moneyInput'

describe('moneyDigits — ce qui part au modèle', () => {
  it('garde les chiffres seuls, retire les zéros de tête', () => {
    expect(moneyDigits('150 000')).toBe('150000')
    expect(moneyDigits('1 2a3 FCFA')).toBe('123')
    expect(moneyDigits('00450')).toBe('450')
    expect(moneyDigits('0')).toBe('0')
    expect(moneyDigits('')).toBe('')
  })
})

describe('formatMoneyInput — ce qui est affiché', () => {
  it('groupe par trois chiffres', () => {
    expect(formatMoneyInput('150000')).toBe('150 000')
    expect(formatMoneyInput('1500000')).toBe('1 500 000')
    expect(formatMoneyInput('900')).toBe('900')
    expect(formatMoneyInput(25000)).toBe('25 000')
  })
  it('vide reste vide, 0 reste 0', () => {
    expect(formatMoneyInput('')).toBe('')
    expect(formatMoneyInput(null)).toBe('')
    expect(formatMoneyInput(undefined)).toBe('')
    expect(formatMoneyInput('0')).toBe('0')
  })
  it('un montant de l\'API avec décimales n\'ajoute pas de chiffres', () => {
    expect(formatMoneyInput('50000.00')).toBe('50 000')
    expect(formatMoneyInput('12500.50')).toBe('12 501')
  })
})

describe('caretAfterDigits — le curseur ne saute pas', () => {
  it('se place après le n-ième chiffre, espaces compris', () => {
    expect(caretAfterDigits('150 000', 3)).toBe(3)
    expect(caretAfterDigits('150 000', 4)).toBe(5)
    expect(caretAfterDigits('1 500 000', 1)).toBe(1)
    expect(caretAfterDigits('1 500 000', 2)).toBe(3)
    expect(caretAfterDigits('150 000', 0)).toBe(0)
    expect(caretAfterDigits('150', 9)).toBe(3)
  })
})
