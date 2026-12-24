import { describe, expect, it } from 'vitest'
import { becomeLandlordDestination, becomeLandlordSteps } from '../app/utils/becomeLandlord'

describe('becomeLandlordSteps — fenêtre «\u00a0Mettre un bien en location\u00a0»', () => {
  it('annonce trois étapes, dans l\'ordre du parcours', () => {
    expect(becomeLandlordSteps(false).map(s => s.title)).toEqual(['Vérifier votre identité', 'Préparer votre bien', 'Recevoir des candidatures'])
  })

  it('identité à vérifier : ce qu\'on demande et le délai, rien de coché', () => {
    const [identity, publish, applications] = becomeLandlordSteps(false)
    expect(identity!.done).toBe(false)
    expect(identity!.text).toBe('Votre pièce d\'identité ou votre permis, et votre nom tel qu\'il y est écrit. Validation sous 24\u00a0h.')
    expect(publish!.done).toBe(false)
    expect(applications!.done).toBe(false)
  })

  it('identité déjà validée : première étape cochée, «\u00a0Déjà fait\u00a0»', () => {
    const [identity, publish] = becomeLandlordSteps(true)
    expect(identity!.done).toBe(true)
    expect(identity!.text).toBe('Déjà fait')
    expect(publish!.done).toBe(false)
  })

  it('suit la règle de l\'API : on prépare pendant l\'examen, l\'annonce est visible dès la validation (#106)', () => {
    expect(becomeLandlordSteps(false)[1]!.text).toBe('Pendant l\'examen : le logement, le prix et des photos. L\'annonce est visible dès la validation.')
    expect(becomeLandlordSteps(false)[2]!.text).toBe('Choisissez votre locataire et signez le bail en ligne.')
  })
})

describe('becomeLandlordDestination — après l\'ajout du rôle', () => {
  it('identité validée : directement l\'espace propriétaire', () => {
    expect(becomeLandlordDestination(true)).toBe('/pro')
  })
  it('sinon la vérification, qui ramène à l\'espace propriétaire à la fin', () => {
    expect(becomeLandlordDestination(false)).toBe('/kyc?redirect=%2Fpro')
  })
})
