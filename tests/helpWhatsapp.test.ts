import { describe, expect, it } from 'vitest'
import { HELP_MESSAGES, helpWhatsappHref, IMMO_CONTACT, whatsappHref } from '../app/utils/contact'

describe('whatsappHref', () => {
  it('garde les chiffres seulement, sans message par défaut', () => {
    expect(whatsappHref('+229 97 00 12 12')).toBe('https://wa.me/22997001212')
  })
  it('pré-remplit le message, encodé', () => {
    expect(whatsappHref('+229 97 00 12 12', 'Bonjour, aide ?')).toBe('https://wa.me/22997001212?text=Bonjour%2C%20aide%20%3F')
  })
})

describe('helpWhatsappHref', () => {
  it("vise le numéro d'Ekaaro avec le message du sujet", () => {
    for (const topic of ['connexion', 'verification', 'paiement', 'question'] as const) {
      const url = new URL(helpWhatsappHref(topic))
      expect(url.pathname).toBe(`/${IMMO_CONTACT.whatsapp.replace(/\D/g, '')}`)
      expect(url.searchParams.get('text')).toBe(HELP_MESSAGES[topic])
    }
  })
})
