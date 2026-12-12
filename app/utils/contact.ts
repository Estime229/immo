/**
 * Formulaire de contact (Lot 56) — mêmes limites que l'API (`POST /contact` :
 * nom ≤ 150, e-mail valide, message ≤ 3 000), dites avant l'envoi.
 */
export interface ContactForm { name: string; email: string; subject: string; message: string }

export function validateContact(f: ContactForm): Partial<Record<keyof ContactForm, string>> {
  const errors: Partial<Record<keyof ContactForm, string>> = {}
  if (!f.name.trim()) errors.name = 'Indiquez votre nom.'
  else if (f.name.trim().length > 150) errors.name = 'Nom trop long (150 caractères au maximum).'
  if (!f.email.trim()) errors.email = 'Indiquez votre adresse e-mail pour recevoir la réponse.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) errors.email = 'Adresse e-mail invalide.'
  if (f.message.trim().length < 10) errors.message = 'Décrivez votre demande en quelques mots (10 caractères au moins).'
  else if (f.message.trim().length > 3000) errors.message = 'Message trop long (3 000 caractères au maximum).'
  return errors
}

/**
 * Coordonnées publiques d'Ekaaro, affichées sur /contact, dans le pied de page et dans la politique
 * de confidentialité — une seule source, pour les corriger partout d'un coup. À CONFIRMER par
 * l'équipe : jamais validées (INTEGRATION-TESTS.md, « coordonnées à confirmer »), et le pied de
 * page affichait une autre adresse (« Boulevard de la Marina ») ; seule celle de /contact est gardée.
 *
 * Pas d'adresse e-mail publique (décision produit) : l'ancienne adresse est retirée partout. On
 * écrit à Ekaaro par le formulaire de /contact (`POST /contact`), par WhatsApp ou par téléphone.
 */
export const IMMO_CONTACT = {
  whatsapp: '+229 97 00 12 12',
  phone: '+229 21 30 45 90',
  addressLines: ['Lot 1247, Fidjrossè Kpota', 'Cotonou, Bénin']
} as const

/** `tel:+22921304590` — chiffres et « + » seulement. */
export function telHref(number: string): string {
  return `tel:${number.replace(/[^\d+]/g, '')}`
}

/**
 * `https://wa.me/22997001212` — wa.me n'accepte que les chiffres, indicatif compris. `text` pré-remplit
 * le message (`?text=`) : la personne n'a plus qu'à appuyer sur « Envoyer ».
 */
export function whatsappHref(number: string, text?: string): string {
  const base = `https://wa.me/${number.replace(/\D/g, '')}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}

/**
 * Aide humaine aux moments où l'on bloque le plus (connexion, vérification d'identité, paiement) :
 * un lien WhatsApp avec un message déjà écrit, pour qu'une personne peu à l'aise à l'écrit n'ait
 * rien à rédiger. Le message reste générique : aucune donnée personnelle dans l'adresse.
 */
export type HelpTopic = 'connexion' | 'verification' | 'paiement' | 'question'

export const HELP_MESSAGES: Record<HelpTopic, string> = {
  connexion: 'Bonjour Ekaaro, j\'ai besoin d\'aide pour me connecter.',
  verification: 'Bonjour Ekaaro, j\'ai besoin d\'aide pour vérifier mon identité.',
  paiement: 'Bonjour Ekaaro, j\'ai besoin d\'aide pour un paiement.',
  question: 'Bonjour Ekaaro, j\'ai une question.'
}

export function helpWhatsappHref(topic: HelpTopic): string {
  return whatsappHref(IMMO_CONTACT.whatsapp, HELP_MESSAGES[topic])
}
