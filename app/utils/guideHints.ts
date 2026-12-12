/**
 * Conseils de page : une ou deux phrases courtes, seulement sur les écrans où l'on bloque (argent,
 * bail, état des lieux, publication, délais). Affichés d'office, chacun se ferme par « Compris »
 * (voir useSeenHints) et se réaffiche depuis la page Aide. Une page absente d'ici n'affiche rien.
 *
 * Règle tenue par tests/guideHints.test.ts : deux phrases au plus, 170 caractères au plus. Chaque
 * phrase dit ce que l'application fait aujourd'hui, limites comprises.
 */
export interface GuideHint {
  text: string
}

export const PAGE_HINTS: Record<string, GuideHint> = {
  '/locataire/bail': { text: 'La caution est gardée par Ekaaro pendant tout le bail : ni vous ni le propriétaire n’y touchez. Après un préavis, le loyer reste dû jusqu’à sa fin.' },
  '/locataire/edl': { text: 'Lisez chaque pièce avant de signer. Ne signez pas si ce qui est écrit ne correspond pas à ce que vous voyez.' },
  '/locataire/wallet': { text: 'Inutile de recharger avant de payer : le bouton «\u00a0Payer\u00a0» demande lui-même le paiement par Mobile Money.' },
  '/locataire/reservations': { text: 'Un séjour réservé se paie dans les 15 minutes. Passé ce délai, les dates sont libérées et rien n’est débité.' },
  '/locataire/demandes': { text: 'Indiquez la ville et «\u00a0séjour\u00a0» ou «\u00a0location\u00a0» : c’est ainsi que les propriétaires trouvent votre demande.' },
  '/locataire/visites': { text: 'Une visite se demande entre 7 h et 20 h, au moins 2 h à l’avance. Le propriétaire confirme, propose un autre horaire ou refuse.' },
  '/locataire/signalements': { text: 'Un signalement porte sur le logement que vous louez. Si le problème revient après «\u00a0Résolu\u00a0», écrivez au propriétaire.' },

  '/pro/biens/ajouter': { text: 'Préparez 5 photos du logement avant de commencer : il en faut au moins 5 pour publier.' },
  '/pro/biens/fiche': { text: 'Un logement occupé ne peut pas être supprimé : terminez d’abord le bail. Une suppression est définitive.' },
  '/pro/baux': { text: 'Le bail devient actif quand le locataire a payé la caution et l’avance. Sans paiement sous 72 heures, vous pouvez l’annuler.' },
  '/pro/candidatures': { text: 'Retenir un candidat est définitif : un bail est préparé et les autres candidats sont prévenus. Relisez le bail, puis envoyez-le.' },
  '/pro/demandes': { text: 'Proposez un logement libre : le locataire est prévenu et une conversation s’ouvre avec lui.' },
  '/pro/visites': { text: 'Confirmez l’horaire ou proposez-en un autre, entre 7 h et 20 h. «\u00a0Marquer réalisée\u00a0» apparaît une fois l’heure passée.' },
  '/pro/reservations': { text: 'Le locataire a 15 minutes pour payer un séjour réservé. Passé ce délai, les dates se libèrent.' },
  '/pro/edl': { text: 'L’état des lieux d’entrée, signé des deux côtés, sert de référence à la sortie.' },
  '/pro/signalements': { text: 'Prenez le problème en charge, faites venir un artisan si besoin, puis marquez-le résolu.' },
  '/pro/artisans': { text: 'Vous payez l’intervention depuis votre solde. Ekaaro garde la part retenue jusqu’à la fin de la garantie.' },
  '/pro/wallet': { text: 'Vos loyers arrivent sur votre solde et se retirent vers Mobile Money dès 500 FCFA. Ekaaro valide chaque retrait avant le virement.' },

  '/artisan/missions': { text: 'Attendez que le propriétaire ou le locataire ait payé via Ekaaro avant de vous déplacer. La part retenue vous est versée à la fin de la garantie.' },
  '/artisan/planning': { text: 'Convenez de la date de passage dans la conversation de l’intervention. «\u00a0Marquer terminée\u00a0» apparaît une fois l’intervention payée.' },
  '/artisan/facturation': { text: 'Votre solde se retire vers Mobile Money dès 500 FCFA. Ekaaro valide chaque retrait avant le virement.' },
  '/artisan/profil': { text: 'Choisissez votre métier : c’est lui qui décide des demandes que vous recevez.' }
}

/**
 * Conseil de la page courante et sa clé (celle que « Compris » mémorise) : correspondance exacte,
 * sinon la rubrique parente (`/pro/baux/123` → `/pro/baux`).
 */
export function hintForPath(path: string): (GuideHint & { key: string }) | null {
  const clean = path.replace(/\/+$/, '') || '/'
  if (PAGE_HINTS[clean]) return { key: clean, ...PAGE_HINTS[clean] }
  const parent = Object.keys(PAGE_HINTS)
    .filter(k => clean.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length)[0]
  return parent ? { key: parent, ...PAGE_HINTS[parent]! } : null
}

/** Nombre de phrases d'un texte d'aide (fin par . ! ? ou …, suivie d'un espace ou de la fin). */
export function sentenceCount(text: string): number {
  return text.trim().split(/(?<=[.!?…])\s+/).filter(Boolean).length
}
