import { describe, expect, it } from 'vitest'
import { deriveVerificationNotice, REVIEW_DELAY, stageAllows, verificationGateCopy, verificationLink, verificationStage } from '../app/utils/kycStatus'

describe('verificationStage', () => {
  it('suit `is_verified`, comme l\'API — même si `kyc_status` est repassé à «\u00a0pending\u00a0» après une modification du profil', () => {
    expect(verificationStage({ is_verified: true, profile: { kyc_status: 'pending' } })).toBe('verified')
  })

  it('un compte neuf (`is_verified: false`, «\u00a0pending\u00a0», rien déposé) est «\u00a0à faire\u00a0», pas «\u00a0en cours\u00a0»', () => {
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'pending' } })).toBe('todo')
  })

  it('«\u00a0pending\u00a0» avec un dossier déposé = en cours d\'examen', () => {
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'pending' } }, true)).toBe('review')
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'in_review' } }, true)).toBe('review')
  })

  it('un refus reste un refus, dossier déposé ou non', () => {
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'rejected' } }, true)).toBe('rejected')
  })

  it('`kyc_status: verified` sans `is_verified` ne donne AUCUN droit (c\'est `is_verified` que lit l\'API)', () => {
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'verified' } })).toBe('todo')
  })

  it('l\'admin est toujours considéré comme vérifié, comme dans VerifiedUserGuard', () => {
    expect(verificationStage({ role: 'admin', is_verified: false })).toBe('verified')
  })

  it('sans utilisateur ou statut inconnu : à faire', () => {
    expect(verificationStage(null)).toBe('todo')
    expect(verificationStage({ is_verified: false, profile: { kyc_status: 'something_new' } }, true)).toBe('todo')
  })
})

describe('deriveVerificationNotice', () => {
  it('ne signale rien pour un compte vérifié', () => {
    expect(deriveVerificationNotice('verified', 'locataire')).toBeNull()
  })

  it('cite les actions réellement bloquées par l\'API, et ce qui reste possible en attendant', () => {
    const pro = deriveVerificationNotice('todo', 'pro')
    expect(pro?.title).toBe('Compte non vérifié')
    expect(pro?.text).toContain('créer un bail, demander un artisan ni retirer d\'argent')
    expect(pro?.text).toContain('Vous pouvez déjà préparer vos biens')
    const tenant = deriveVerificationNotice('todo', 'locataire')?.text
    expect(tenant).toContain('vous ne pouvez pas signer un bail ni retirer d\'argent')
    expect(tenant).not.toMatch(/visite|candidat/)
  })

  it('locataire : rappelle qu\'une pièce déposée suffit pour payer un séjour, et annonce le délai', () => {
    expect(deriveVerificationNotice('todo', 'locataire')?.text).toContain('Pour payer un séjour')
    expect(deriveVerificationNotice('review', 'locataire')?.text).toContain('Vous pouvez déjà payer un séjour')
    expect(deriveVerificationNotice('review', 'pro')?.text).not.toContain('séjour')
    expect(deriveVerificationNotice('review', 'pro')?.text).toContain(REVIEW_DELAY)
  })

  it('en cours d\'examen : bleu, suivi du dossier', () => {
    const n = deriveVerificationNotice('review', 'pro')
    expect(n?.tone).toBe('info')
    expect(n?.cta).toBe('Suivre ma vérification')
  })

  it('refus : rouge, redépôt', () => {
    const n = deriveVerificationNotice('rejected', 'locataire')
    expect(n?.tone).toBe('danger')
    expect(n?.cta).toBe('Redéposer mes documents')
  })

  it('artisan : seul le retrait est bloqué', () => {
    const n = deriveVerificationNotice('todo', 'artisan')
    expect(n?.text).toContain('vous ne pouvez pas retirer d\'argent')
    expect(n?.text).toContain('déjà répondre aux demandes')
  })
})

describe('verificationGateCopy / verificationLink', () => {
  it('reprend l\'action touchée dans le texte', () => {
    expect(verificationGateCopy('todo', 'publier un bien').text).toContain('avant de publier un bien')
    expect(verificationGateCopy('todo', 'envoyer ce bail').text).toContain('avant d\'envoyer ce bail')
    expect(verificationGateCopy('review', 'demander une visite').text).toContain('Vous pourrez demander une visite')
    expect(verificationGateCopy('rejected', 'candidater à un logement').cta).toBe('Redéposer mes documents')
  })

  it('pièce déposée (payer un séjour) : demande seulement de déposer la pièce', () => {
    const c = verificationGateCopy('todo', 'payer ce séjour', 'deposited')
    expect(c.title).toBe('Déposez votre pièce d\'identité')
    expect(c.text).toContain('Pour payer ce séjour')
    expect(c.cta).toBe('Déposer ma pièce')
    expect(verificationGateCopy('rejected', 'payer ce séjour', 'deposited').text).toContain('Déposez-en une nouvelle')
  })

  it('annonce le délai de validation', () => {
    expect(verificationGateCopy('todo', 'publier un bien').text).toContain(REVIEW_DELAY)
    expect(verificationGateCopy('review', 'signer votre bail').text).toContain(REVIEW_DELAY)
  })

  it('ramène à la page d\'origine après le parcours', () => {
    expect(verificationLink()).toBe('/kyc')
    expect(verificationLink('/biens/abc?unit=1')).toBe('/kyc?redirect=%2Fbiens%2Fabc%3Funit%3D1')
  })
})

describe('stageAllows', () => {
  it('identité validée : seulement « vérifié »', () => {
    expect(stageAllows('verified', 'verified')).toBe(true)
    expect(stageAllows('review', 'verified')).toBe(false)
  })
  it('pièce déposée : « en cours d\'examen » suffit, pas un refus ni « à faire »', () => {
    expect(stageAllows('review', 'deposited')).toBe(true)
    expect(stageAllows('verified', 'deposited')).toBe(true)
    expect(stageAllows('rejected', 'deposited')).toBe(false)
    expect(stageAllows('todo', 'deposited')).toBe(false)
  })
})
