import type { LeaseInvoice } from './tenant'

/**
 * Restitution de la caution (`/deposits`, #57) : une par bail terminé, ouverte par l'API. L'état des
 * lieux de sortie signé, le propriétaire a 7 jours pour demander une retenue ; sans demande, tout est
 * rendu. Le locataire accepte ou refuse ; en cas de désaccord, l'équipe Ekaaro décide.
 */
export type DepositStatus = 'awaiting_inventory' | 'claim_window' | 'claimed' | 'disputed' | 'settled'

export interface DepositInvoice { id: string; title: string; amount: number; due_date: string; status: LeaseInvoice['status'] }
export interface DepositPerson { id: string; first_name?: string | null; last_name?: string | null }

export interface DepositClaim {
  amount: number
  reason: string
  photo_count: number
  claimed_at: string
  response_deadline: string
  /** Loyers impayés que la retenue réglerait. */
  invoices: DepositInvoice[]
  tenant_response: string | null
  disputed_at: string | null
}

export interface Deposit {
  id: string
  lease_id: string
  viewer_role: 'tenant' | 'landlord' | 'team' | 'admin'
  status: DepositStatus
  outcome: 'no_claim' | 'released' | 'accepted' | 'decided' | null
  deposit_amount: number
  /** Loyers payés d'avance et pas utilisés : rendus au locataire en même temps. */
  unused_rent_amount: number
  lease_ended_at: string
  inventory_deadline: string
  claim_deadline: string | null
  claim: DepositClaim | null
  unpaid_invoices: DepositInvoice[]
  retained_amount: number | null
  refunded_amount: number | null
  decision_note: string | null
  settled_at: string | null
  unit: { id: string; name: string } | null
  property: { id: string; name: string } | null
  tenant: DepositPerson | null
  landlord: DepositPerson | null
}

export interface DepositClaimPayload { amount: number; reason: string; photos?: string[]; invoice_ids?: string[] }
