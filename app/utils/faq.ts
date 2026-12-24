/**
 * Questions fréquentes (/faq). Réponses réécrites d'après le comportement réel de l'application :
 * deux phrases au plus, des mots simples (règle tenue par tests/faq.test.ts). Les documents demandés
 * suivent `ROLE_DOCS` et `docsOptionalFor` (utils/kycWizard.ts) ; le paiement suit useTenantPayFlow
 * (le portefeuille sert d'abord, Mobile Money paie le reste).
 */
export interface FaqItem { question: string; answer: string }

export const FAQ: Record<string, FaqItem[]> = {
  Locataires: [
    { question: 'Comment réserver un séjour ?', answer: "Choisissez vos dates sur l'annonce : le total s'affiche avant de payer. Vos dates sont gardées 15 minutes, le temps de payer par Mobile Money." },
    { question: "Puis-je visiter avant de m'engager ?", answer: "Oui, pour une location : sur l'annonce, touchez «\u00a0Demander une visite\u00a0» et proposez une date. Le propriétaire confirme, propose un autre horaire ou refuse." },
    { question: 'Comment candidater pour une location ?', answer: "Sur l'annonce, envoyez une candidature avec votre date d'arrivée : rien n'est payé à ce moment-là. Si le propriétaire vous retient, il prépare le bail." },
    { question: 'Le propriétaire ne répond pas, que faire ?', answer: "Votre demande reste en attente tant qu'il n'a pas répondu. Vous pouvez l'annuler depuis «\u00a0Mes visites\u00a0» ou «\u00a0Mes candidatures\u00a0» et chercher un autre logement." },
    { question: 'Comment sont vérifiés les propriétaires ?', answer: "Chaque propriétaire envoie sa pièce d'identité, examinée par l'équipe Ekaaro sous 24\u00a0h. Tant qu'elle n'est pas validée, ses annonces restent invisibles." }
  ],
  'Propriétaires': [
    { question: "Combien coûte la publication d'une annonce ?", answer: "Les tarifs pour les propriétaires ne sont pas encore publiés. Écrivez-nous pour les connaître avant de publier." },
    { question: 'Comment suis-je payé ?', answer: "Le loyer payé par le locataire arrive sur votre solde Ekaaro. Vous le retirez ensuite vers votre numéro Mobile Money." },
    { question: "Que se passe-t-il en cas d'impayé ?", answer: "Si le locataire a versé une avance, elle paie automatiquement l'échéance manquée. Sinon, l'échéance passe en impayé après un délai de grâce et vous la voyez dans vos locations." },
    { question: 'Comment préparer un recouvrement ?', answer: "Sur la page du bail, ouvrez le menu et demandez un dossier de recouvrement : un PDF payant avec le bail, les loyers impayés et les avis de retard, à remettre à un huissier avec le contrat. Il ne remplace pas une mise en demeure." },
    { question: 'Puis-je confier mes biens à une agence ?', answer: "Oui, avec un mandat : l'agent ne gère que les biens que vous choisissez. Vous gardez la vue sur vos loyers et pouvez arrêter le mandat à tout moment." }
  ],
  'Paiements et caution': [
    { question: 'Comment payer le loyer ?', answer: "Appuyez sur «\u00a0Payer\u00a0» : le paiement se fait par Mobile Money (MTN ou Moov), sans recharger avant. L'argent déjà sur votre portefeuille sert en premier." },
    { question: 'Le paiement ne se confirme pas, que faire ?', answer: "Ne payez pas une deuxième fois : l'application vérifie elle-même si l'argent est arrivé. Si rien ne bouge, touchez «\u00a0Vérifier à nouveau\u00a0» ou écrivez-nous sur WhatsApp." },
    { question: "Qu'est-ce que la caution gardée par Ekaaro ?", answer: "Payée avec l'avance, la caution est gardée par Ekaaro pendant tout le bail : ni vous ni le propriétaire n'y touchez. Après l'état des lieux de sortie, le propriétaire a 7 jours pour demander une retenue ; sinon, elle est rendue en entier sur votre solde." },
    { question: 'Et si je ne suis pas d\'accord avec une retenue ?', answer: "Refusez-la dans «\u00a0Ma location\u00a0», sous 7 jours, en expliquant pourquoi. L'équipe Ekaaro compare les deux états des lieux et les photos, puis décide." },
    { question: 'La caution peut-elle dépasser trois mois de loyer ?', answer: "Non, la loi 2022-30 la limite à trois mois de loyer pour une location. Un bail ne peut aller au-delà qu'avec l'accord des deux parties." },
    { question: 'À quoi sert mon solde ?', answer: "Il paie votre loyer, la caution et l'avance, ou un séjour. Vous pouvez aussi le retirer vers votre numéro Mobile Money." }
  ],
  'Sécurité et vérification': [
    { question: 'Quels documents dois-je fournir pour être vérifié ?', answer: "Votre pièce d'identité ou votre permis : carte d'identité ou CIP, passeport, carte de séjour ou permis de conduire, validés sous 24\u00a0h. Les autres justificatifs sont facultatifs ; une société ajoute son IFU et son RCCM, un artisan un justificatif comme son assurance." },
    { question: 'Je ne suis pas salarié, comment faire ?', answer: "Ce n'est pas un problème : pour un locataire, la pièce d'identité suffit. Vous pouvez ajouter une attestation ou un justificatif de domicile si vous en avez." },
    { question: 'Le code de connexion arrive-t-il par SMS ?', answer: "Non, le code arrive par email. Vérifiez vos courriers indésirables, puis demandez un nouveau code si besoin." },
    { question: 'Mon compte est suspendu, que faire ?', answer: "Vos données restent intactes. Écrivez-nous pour connaître le motif et régler la situation." }
  ]
}
