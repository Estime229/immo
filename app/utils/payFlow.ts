import { RECHARGE_MIN } from './wallet'

/**
 * Paiement direct (audit « utilisateur le moins instruit », #6) : la personne paie le montant dû
 * par Mobile Money, sans passer par « recharger le portefeuille, puis payer ». Côté API, le chemin
 * reste celui qui est vérifié en direct : une recharge (`/payment/checkout`, confirmée par
 * `verify-return`), suivie aussitôt du débit habituel (loyer, séjour, caution et avance).
 *
 * Ce qui est déjà sur le portefeuille est utilisé d'abord ; Mobile Money ne paie que le reste,
 * jamais moins que le minimum accepté par checkout (le surplus reste sur le portefeuille).
 */
export interface PaySplit {
  /** Pris sur le portefeuille. */
  fromWallet: number
  /** Demandé par Mobile Money (0 : le portefeuille suffit). */
  toCharge: number
  /** Ce qui restera sur le portefeuille parce que le minimum Mobile Money dépasse le reste dû. */
  leftOver: number
}

export function paySplit(total: number, spendable: number): PaySplit {
  const due = Math.max(0, Math.round(total))
  const available = Math.max(0, Math.floor(spendable))
  if (available >= due) return { fromWallet: due, toCharge: 0, leftOver: 0 }
  const missing = due - available
  const toCharge = Math.max(missing, RECHARGE_MIN)
  return { fromWallet: available, toCharge, leftOver: toCharge - missing }
}
