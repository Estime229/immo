/**
 * Voir 12-INTEGRATION-LOCATAIRE.md, IL4, point 4 : cinq types déclarés dans
 * le schéma Swagger, trois de plus observés en réalité et absents du schéma
 * — précisément les trois mouvements les plus importants du produit. Les
 * huit sont couverts ici ; un type inconnu retombe sur une mise en forme
 * lisible plutôt que d'afficher le snake_case brut.
 */
export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  rent: 'Loyer',
  saving: 'Recharge',
  commission: 'Commission',
  withdrawal: 'Retrait',
  service_fee: 'Frais de service',
  service_fee_refund: 'Frais de service remboursés',
  lease_entry_payment: 'Caution et avance',
  short_stay_booking_payment: 'Séjour',
  short_stay_booking_refund: 'Remboursement de séjour',
  artisan_intervention_payment: "Intervention d'artisan",
  deposit_refund: 'Caution rendue',
  deposit_retention: 'Retenue sur la caution',
  unused_rent_refund: "Loyers payés d'avance rendus"
}

function humanizeSnakeCase(value: string): string {
  const words = value.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function transactionTypeLabel(type: string): string {
  return TRANSACTION_TYPE_LABELS[type] ?? humanizeSnakeCase(type)
}
