import { verificationLink } from '~/utils/kycStatus'

/**
 * Fenêtre « Mettre un bien en location » (components/layout/BecomeLandlordModal.vue), ouverte à un
 * compte connecté seulement locataire : depuis l'interrupteur des espaces, la page /louer et le menu
 * de l'île. Elle annonce le parcours avant d'ajouter le rôle `landlord` au compte.
 *
 * Ces étapes suivent la règle de l'API : un propriétaire prépare ses biens pendant l'examen de sa
 * pièce, et ses annonces deviennent visibles dès la validation (BACKEND-ISSUES.md #106).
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
    { key: 'publish', title: 'Préparer votre bien', text: identityVerified ? 'Le logement, le prix et des photos.' : 'Pendant l\'examen : le logement, le prix et des photos. L\'annonce est visible dès la validation.', done: false },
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
