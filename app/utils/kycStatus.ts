/**
 * Vérification d'identité : ce qu'un compte peut faire, et quoi lui dire.
 *
 * Seule source de vérité pour les droits : `users.is_verified`. C'est ce que lit
 * `VerifiedUserGuard` côté API (code backend relu, et contrôlé en production le
 * 2026-09-28 : `false` pour un compte neuf, `true` seulement après validation du
 * KYC par un admin). `profile.kyc_status` ne sert qu'à nuancer le message : il
 * vaut déjà `pending` sur un compte neuf qui n'a rien déposé, et repasse à
 * `pending` à chaque modification du profil sans retirer les droits
 * (BACKEND-ISSUES #7). Il n'a pas d'énumération publiée sur le Swagger :
 * traité en chaîne libre.
 */
export type VerificationSpace = 'locataire' | 'pro' | 'artisan'

/** `todo` : rien de déposé · `review` : dossier envoyé, en attente d'un admin · `rejected` : refusé. */
export type VerificationStage = 'verified' | 'todo' | 'review' | 'rejected'

/**
 * Délai d'examen annoncé partout (décision produit du 21/12/2026). C'est un engagement de l'équipe
 * Ekaaro, pas une garantie de l'API : ne l'écrire qu'à travers cette constante.
 */
export const REVIEW_DELAY = 'sous 24\u00a0h'

/**
 * Ce qu'une action exige :
 * - `verified` : identité validée par l'équipe (créer, envoyer ou signer un bail, retirer de l'argent,
 *   demander un artisan) ;
 * - `deposited` : pièce déposée, même en cours d'examen (payer un séjour : l'équipe la valide avant
 *   l'arrivée, décision du 21/12/2026, BACKEND-ISSUES #105).
 */
export type VerificationLevel = 'verified' | 'deposited'

/** L'étape suffit-elle pour l'action ? Une pièce refusée ne compte plus comme déposée. */
export function stageAllows(stage: VerificationStage, level: VerificationLevel): boolean {
  return stage === 'verified' || (level === 'deposited' && stage === 'review')
}

/** Pastille d'étape affichée dans les pages profil des trois espaces. */
export const VERIFICATION_STAGE_BADGE: Record<VerificationStage, { label: string; tone: 'ok' | 'warn' | 'danger' | 'info' }> = {
  verified: { label: 'Vérifiée', tone: 'ok' },
  review: { label: "En cours d'examen", tone: 'info' },
  rejected: { label: 'Refusée', tone: 'danger' },
  todo: { label: 'À faire', tone: 'warn' }
}

export interface VerificationNotice {
  tone: 'warn' | 'danger' | 'info'
  title: string
  text: string
  cta: string
}

export interface VerificationSubject {
  role?: string
  is_verified?: boolean
  profile?: { kyc_status?: string } | null
}

/**
 * Actions bloquées tant que `is_verified` est faux, comme `VerifiedUserGuard` côté API (403
 * `error.KYC_REQUIRED`) : créer, envoyer ou signer un bail, retirer de l'argent, demander un artisan.
 * Visiter, candidater et préparer ses biens ne demandent rien (décision du 21/12/2026) ; l'API cache
 * aux locataires les annonces d'un propriétaire pas encore vérifié. Payer un séjour demande
 * seulement une pièce déposée.
 */
const BLOCKED_ACTIONS: Record<VerificationSpace, string> = {
  locataire: 'signer un bail ni retirer d\'argent',
  pro: 'mettre vos annonces en ligne, créer un bail, demander un artisan ni retirer d\'argent',
  artisan: 'retirer d\'argent'
}
/** Ce qui reste possible en attendant : dit à la suite du blocage. */
const ALLOWED_MEANWHILE: Record<VerificationSpace, Record<'todo' | 'review', string>> = {
  locataire: { todo: ' Pour payer un séjour, il suffit d\'avoir déposé votre pièce.', review: ' Vous pouvez déjà payer un séjour.' },
  pro: { todo: ' Vous pouvez déjà préparer vos biens.', review: ' Vous pouvez déjà préparer vos biens.' },
  artisan: { todo: ' Vous pouvez déjà répondre aux demandes.', review: ' Vous pouvez déjà répondre aux demandes.' }
}

/**
 * `submitted` : dossier déposé (voir `isDossierSubmitted`, utils/kycWizard.ts) — pièce d'identité
 * présente (`GET /user/:id/id-card` → 200), plus un justificatif pour l'artisan seulement. Même
 * règle que l'introduction de /kyc. `has_id_card` de `/auth/me` ne peut pas servir : il reste
 * `false` même après le dépôt d'une pièce (constaté par im-a0).
 */
export function verificationStage(user: VerificationSubject | null | undefined, submitted = false): VerificationStage {
  if (!user) return 'todo'
  if (user.role === 'admin' || user.is_verified === true) return 'verified'
  const status = user.profile?.kyc_status
  if (status === 'rejected') return 'rejected'
  if ((status === 'pending' || status === 'in_review') && submitted) return 'review'
  return 'todo'
}

/** Lien du parcours de vérification : son introduction s'adapte d'elle-même au statut ; `?redirect=` ramène à la page d'origine à la fin. */
export function verificationLink(redirect?: string) {
  return redirect ? `/kyc?redirect=${encodeURIComponent(redirect)}` : '/kyc'
}

/** Bandeau des tableaux de bord et carte de la barre latérale. `null` si vérifié. */
export function deriveVerificationNotice(stage: VerificationStage, space: VerificationSpace): VerificationNotice | null {
  if (stage === 'verified') return null
  const blocked = BLOCKED_ACTIONS[space]
  if (stage === 'rejected') {
    return {
      tone: 'danger',
      title: 'Vérification refusée',
      text: `Un ou plusieurs documents ont été refusés. Tant que votre identité n'est pas vérifiée, vous ne pouvez pas ${blocked}.`,
      cta: 'Redéposer mes documents'
    }
  }
  if (stage === 'review') {
    return {
      tone: 'info',
      title: 'Vérification en cours',
      text: `L'équipe Ekaaro examine vos documents, avec une réponse ${REVIEW_DELAY}. D'ici là, vous ne pouvez pas ${blocked}.${ALLOWED_MEANWHILE[space].review}`,
      cta: 'Suivre ma vérification'
    }
  }
  return {
    tone: 'warn',
    title: 'Compte non vérifié',
    text: `Déposez votre pièce d'identité ou votre permis pour faire vérifier votre compte (validation ${REVIEW_DELAY}). Sans vérification, vous ne pouvez pas ${blocked}.${ALLOWED_MEANWHILE[space].todo}`,
    cta: 'Vérifier mon compte'
  }
}

/**
 * Fenêtre affichée quand on touche une action verrouillée. `action` est à l'infinitif (« publier un bien »).
 * `level` : ce que l'action exige (voir `VerificationLevel`). Pour `deposited`, la fenêtre ne s'ouvre
 * qu'en « à faire » ou « refusé » : elle demande seulement de déposer la pièce.
 */
export function verificationGateCopy(stage: VerificationStage, action: string, level: VerificationLevel = 'verified') {
  if (stage === 'review') {
    return {
      title: 'Vérification en cours',
      text: `Vos documents sont en cours d'examen, avec une réponse ${REVIEW_DELAY}. Vous pourrez ${action} dès que votre identité sera validée.`,
      cta: 'Suivre ma vérification'
    }
  }
  if (stage === 'rejected') {
    return {
      title: 'Vérification refusée',
      text: level === 'deposited'
        ? `Votre pièce d'identité a été refusée. Déposez-en une nouvelle pour pouvoir ${action}.`
        : `Un ou plusieurs documents ont été refusés. Redéposez-les pour pouvoir ${action}.`,
      cta: 'Redéposer mes documents'
    }
  }
  if (level === 'deposited') {
    return {
      title: 'Déposez votre pièce d\'identité',
      text: `Pour ${action}, déposez d'abord votre pièce d'identité ou votre permis : quelques minutes suffisent, et vous pourrez payer tout de suite. L'équipe Ekaaro la vérifie avant votre arrivée.`,
      cta: 'Déposer ma pièce'
    }
  }
  return {
    title: 'Vérifiez votre compte',
    text: `Pour la sécurité de tous, Ekaaro vérifie l'identité de chacun avant ${/^[aeiouyéèêh]/i.test(action) ? 'd\'' : 'de '}${action}. Votre pièce d'identité ou votre permis suffit : quelques minutes pour la déposer, validation ${REVIEW_DELAY}.`,
    cta: 'Vérifier mon compte'
  }
}
