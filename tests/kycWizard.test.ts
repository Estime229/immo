import { describe, expect, it } from 'vitest'
import { asStep, blockReason, cardUsable, checklist, coordErrors, docsOptionalFor, ID_TYPES, idTypeOf, isDossierSubmitted, missingSides, nextStep, prevStep, progressIndex, ROLE_DOCS, stackLayout } from '../app/utils/kycWizard'

const base = { idType: null, idCardOnFile: false, keepExistingCard: false, missingSides: [], docCount: 0, coordValid: true } as const

describe('enchaînement des étapes', () => {
  it('avance et recule dans l\'ordre, termine sur «\u00a0envoyé\u00a0»', () => {
    expect(nextStep('intro')).toBe('piece')
    expect(nextStep('piece')).toBe('photos')
    expect(nextStep('recap')).toBe('envoye')
    expect(prevStep('documents')).toBe('photos')
    expect(prevStep('piece')).toBe('intro')
  })
  it('lit l\'étape dans l\'URL, avec repli sur l\'introduction', () => {
    expect(asStep('documents')).toBe('documents')
    expect(asStep('nimporte')).toBe('intro')
    expect(asStep(undefined)).toBe('intro')
  })
  it('regroupe les deux écrans de la pièce dans le même segment de progression', () => {
    expect([progressIndex('piece'), progressIndex('photos'), progressIndex('documents'), progressIndex('recap')]).toEqual([0, 0, 1, 3])
  })
})

describe('pièce d\'identité', () => {
  const cni = idTypeOf('cni')!
  const passeport = idTypeOf('passeport')!
  it('propose quatre pièces, recto/verso sauf le passeport', () => {
    expect(ID_TYPES.map(t => t.key)).toEqual(['cni', 'passeport', 'permis', 'sejour'])
    expect(passeport.sides).toEqual(['photo'])
    expect(cni.sides).toEqual(['recto', 'verso'])
  })
  it('demande les faces manquantes ; un PDF vaut le document entier', () => {
    expect(missingSides(cni, {})).toEqual(['recto', 'verso'])
    expect(missingSides(cni, { recto: { type: 'image/jpeg' } })).toEqual(['verso'])
    expect(missingSides(cni, { recto: { type: 'application/pdf' } })).toEqual([])
    expect(missingSides(passeport, { photo: { type: 'image/png' } })).toEqual([])
  })
  it('bloque «\u00a0Suivant\u00a0» tant qu\'il manque une face, sauf si la pièce déposée est gardée', () => {
    expect(blockReason('piece', base)).toContain('Choisissez')
    expect(blockReason('photos', { ...base, idType: 'cni', missingSides: ['verso'] })).toBe('Ajoutez encore : verso.')
    expect(blockReason('photos', { ...base, idType: 'cni', missingSides: [] })).toBeNull()
    expect(blockReason('photos', { ...base, idCardOnFile: true, keepExistingCard: true })).toBeNull()
  })
  it('assemble recto et verso à la même largeur, sous la hauteur maximale', () => {
    const l = stackLayout({ w: 4000, h: 2500 }, { w: 3000, h: 1900 })
    expect(l.a.w).toBe(l.b.w)
    expect(l.a.w).toBeLessThanOrEqual(1600)
    expect(l.b.y).toBeGreaterThan(l.a.y + l.a.h)
    const tall = stackLayout({ w: 1000, h: 3000 }, { w: 1000, h: 3000 })
    expect(tall.height).toBeLessThanOrEqual(2800 + 1)
  })
})

describe('justificatifs et coordonnées', () => {
  it('propose des documents adaptés à chaque profil, un recommandé', () => {
    expect(ROLE_DOCS.bailleur.map(d => d.type)).toContain('title_deed')
    expect(ROLE_DOCS.artisan.find(d => d.recommended)?.type).toBe('artisan_insurance')
    for (const docs of Object.values(ROLE_DOCS)) expect(docs.filter(d => d.recommended)).toHaveLength(1)
    expect(blockReason('documents', { ...base, docCount: 0 })).toContain('au moins un')
    expect(blockReason('documents', { ...base, docCount: 2 })).toBeNull()
  })
  it('justificatifs facultatifs pour le locataire et le propriétaire (21/12/2026) : la pièce d\'identité suffit', () => {
    expect(docsOptionalFor('locataire')).toBe(true)
    expect(docsOptionalFor('bailleur')).toBe(true)
    expect(docsOptionalFor('artisan')).toBe(false)
    expect(blockReason('documents', { ...base, docCount: 0, docsOptional: true })).toBeNull()
    expect(checklist({ idCardOnFile: true, docCount: 0, nameSaved: true, docsOptional: true })[1]!.detail).toBe('Facultatif')
  })
  it('exige le nom (sauf déjà enregistré) ; « en mon nom » ne demande rien d\'autre', () => {
    const f = { fullName: '', phone: '', company: '', ifu: '', rccm: '' }
    expect(coordErrors(f, { business: false, nameSaved: false, phoneSaved: true }).fullName).toBeTruthy()
    expect(coordErrors(f, { business: false, nameSaved: true, phoneSaved: true })).toEqual({})
  })
  it('téléphone : demandé une fois, au format béninois', () => {
    const f = { fullName: 'Koffi Dossou', phone: '', company: '', ifu: '', rccm: '' }
    const opts = { business: false, nameSaved: false, phoneSaved: false }
    expect(coordErrors(f, opts).phone).toBe('Indiquez votre numéro de téléphone.')
    expect(coordErrors({ ...f, phone: '01 97 00 00 00' }, opts)).toEqual({})
    expect(coordErrors({ ...f, phone: '123' }, { ...opts, phoneSaved: true }).phone).toContain('invalide')
    expect(coordErrors(f, { ...opts, phoneSaved: true })).toEqual({})
  })
  it('« au nom d\'une société » : nom de la société, IFU et RCCM obligatoires et au bon format', () => {
    const f = { fullName: 'Koffi Dossou', phone: '', company: '', ifu: '', rccm: '' }
    expect(Object.keys(coordErrors(f, { business: true, nameSaved: false, phoneSaved: true })).sort()).toEqual(['company', 'ifu', 'rccm'])
    expect(coordErrors({ ...f, company: 'SCI Les Palmiers', ifu: '123', rccm: 'RB/COT/25 A 1234' }, { business: true, nameSaved: false, phoneSaved: true }).ifu).toContain('13 chiffres')
    expect(coordErrors({ ...f, company: 'SCI Les Palmiers', ifu: '1234567890123', rccm: 'RB/COT/25 A 1234' }, { business: true, nameSaved: false, phoneSaved: true })).toEqual({})
  })
  it('« au nom d\'une société » : ce qui est déjà enregistré n\'est pas à ressaisir', () => {
    const f = { fullName: '', phone: '', company: '', ifu: '', rccm: '' }
    expect(coordErrors(f, { business: true, nameSaved: true, phoneSaved: true, saved: { company: true, ifu: true, rccm: true } })).toEqual({})
    expect(coordErrors({ ...f, ifu: '12' }, { business: true, nameSaved: true, phoneSaved: true, saved: { company: true, ifu: true, rccm: true } }).ifu).toContain('13 chiffres')
  })
  it('dossier déposé : la pièce seule, sauf pour l\'artisan qui ajoute un justificatif', () => {
    expect(isDossierSubmitted({ idCardOnFile: true, docCount: 0, role: 'locataire' })).toBe(true)
    expect(isDossierSubmitted({ idCardOnFile: true, docCount: 0, role: 'bailleur' })).toBe(true)
    expect(isDossierSubmitted({ idCardOnFile: true, docCount: 0, role: 'artisan' })).toBe(false)
    expect(isDossierSubmitted({ idCardOnFile: true, docCount: 1, role: 'artisan' })).toBe(true)
    expect(isDossierSubmitted({ idCardOnFile: false, docCount: 3, role: 'bailleur' })).toBe(false)
  })
  it('résume l\'avancement', () => {
    expect(checklist({ idCardOnFile: true, docCount: 1, nameSaved: false }).map(c => [c.label, c.done, c.detail])).toEqual([
      ["Pièce d'identité", true, 'Déposée'], ['Justificatifs', true, '1 document déposé'], ['Coordonnées', false, 'À compléter']
    ])
  })
})

describe('envoi du dossier', () => {
  it('refuse un dossier sans pièce, même quand les justificatifs sont facultatifs', () => {
    expect(blockReason('recap', { ...base, docsOptional: true })).toContain('pièce d\'identité')
    expect(blockReason('recap', { ...base, idCardOnFile: true, docsOptional: true })).toBeNull()
    expect(blockReason('recap', { ...base, idCardOnFile: true })).toContain('justificatif')
  })
  it('ne réutilise pas une pièce refusée, sauf pour l\'artisan ou une fois renvoyée', () => {
    const refused = { onFile: true, rejected: true, resent: false }
    expect(cardUsable({ ...refused, role: 'locataire' })).toBe(false)
    expect(cardUsable({ ...refused, resent: true, role: 'bailleur' })).toBe(true)
    expect(cardUsable({ ...refused, role: 'artisan' })).toBe(true)
    expect(cardUsable({ onFile: false, rejected: false, resent: false, role: 'locataire' })).toBe(false)
  })
})
