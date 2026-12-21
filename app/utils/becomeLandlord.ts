import { verificationLink } from '~/utils/kycStatus'

/**
 * Fenêtre « Mettre un bien en location » (components/layout/BecomeLandlordModal.vue), ouverte à un
 * compte connecté seulement locataire : depuis l'interrupteur des espaces, la page /louer et le menu
 * de l'île. Elle annonce le parcours avant d'ajouter le rôle `landlord` au compte.
 *
 * Ces étapes décrivent la règle actuelle de l'API : publier un bien exige une identité validée
 * (`VerifiedUserGuard`). Quand l'API permettra de préparer ses biens pendant l'examen
 * (BACKEND-ISSUES.md #106), l'étape 2 deviendra « Préparez votre bien pendant l'examen ».
 *
 * Logique pure, testée dans tests/becomeLandlord.test.ts.
 */
export interface BecomeLandlordStep {
  key: 'identity' | 'publish' | 'applications'
  title: string
  text: string
  /** Étape déjà faite : cochée dans la fenêtre. */
  done: boolean
}

export function becomeLandlordSteps(identityVerified: boolean): BecomeLandlordStep[] {
  return [
    {
      key: 'identity',
      title: 'Vérifier votre identité',
      text: identityVerified ? 'Déjà fait' : 'Votre pièce d\'identité ou votre permis, et votre nom tel qu\'il y est écrit. Validation sous 24\u00a0h.',
      done: identityVerified
    },
    { key: 'publish', title: 'Publier votre bien', text: 'Dès la validation : le logement, le prix et des photos.', done: false },
    { key: 'applications', title: 'Recevoir des candidatures', text: 'Choisissez votre locataire et signez le bail en ligne.', done: false }
  ]
}

/**
 * Où mène le bouton « Ajouter l'espace propriétaire », une fois le rôle ajouté et actif : l'espace
 * propriétaire si l'identité est validée, sinon la vérification, qui y ramène à la fin.
 */
export function becomeLandlordDestination(identityVerified: boolean): string {
  return identityVerified ? '/pro' : verificationLink('/pro')
}
