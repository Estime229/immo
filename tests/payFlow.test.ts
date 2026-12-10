import { describe, expect, it } from 'vitest'
import { paySplit } from '../app/utils/payFlow'

describe('paySplit — portefeuille d\'abord, Mobile Money pour le reste', () => {
  it('portefeuille suffisant : rien à demander par Mobile Money', () => {
    expect(paySplit(90000, 120000)).toEqual({ fromWallet: 90000, toCharge: 0, leftOver: 0 })
    expect(paySplit(90000, 90000)).toEqual({ fromWallet: 90000, toCharge: 0, leftOver: 0 })
  })
  it('portefeuille vide : tout par Mobile Money', () => {
    expect(paySplit(90000, 0)).toEqual({ fromWallet: 0, toCharge: 90000, leftOver: 0 })
  })
  it('portefeuille partiel : Mobile Money paie seulement le reste', () => {
    expect(paySplit(90000, 30000)).toEqual({ fromWallet: 30000, toCharge: 60000, leftOver: 0 })
  })
  it('reste sous le minimum de 500 F : 500 F demandés, le surplus reste sur le portefeuille', () => {
    expect(paySplit(90000, 89800)).toEqual({ fromWallet: 89800, toCharge: 500, leftOver: 300 })
  })
  it('solde négatif ou montants décimaux de l\'API', () => {
    expect(paySplit(90000, -5000)).toEqual({ fromWallet: 0, toCharge: 90000, leftOver: 0 })
    expect(paySplit(50000.4, 0)).toEqual({ fromWallet: 0, toCharge: 50000, leftOver: 0 })
  })
})
