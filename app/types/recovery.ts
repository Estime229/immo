/**
 * Dossier de recouvrement (`/bailiff`) : PDF payant qui réunit le bail, les loyers impayés et les avis
 * envoyés, à remettre à un huissier. Les échéances sont figées au moment du paiement.
 */
export interface RecoveryDossier {
  id: string
  lease_id: string
  /** `failed` : abandonné après plusieurs essais, les frais sont rendus. */
  status: 'pending' | 'ready' | 'failed'
  created_at: string
  fee: number
  refunded: boolean
  invoice_ids: string[]
  invoices_count: number
  total_arrears: number
  download_url: string | null
}

export interface RecoveryList {
  /** Prix du prochain dossier (réglage de l'équipe Ekaaro). */
  fee: number
  dossiers: RecoveryDossier[]
}

export interface RecoveryRequest {
  dossier: RecoveryDossier
  /** `false` : un dossier déjà payé couvre les mêmes loyers, rien n'est débité. */
  charged: boolean
}
