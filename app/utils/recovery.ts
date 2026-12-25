import type { LeaseInvoice } from '../types/tenant'
import type { RecoveryDossier } from '../types/recovery'
import { formatFcfa } from '../composables/useProperties'

type Debt = Pick<LeaseInvoice, 'id' | 'status'>

/** Le dossier déjà payé qui couvre exactement les loyers impayés actuels : l'API le renvoie sans frais. */
export function dossierForDebt(dossiers: ReadonlyArray<RecoveryDossier>, invoices: ReadonlyArray<Debt> | null | undefined): RecoveryDossier | null {
  const due = (invoices ?? []).filter(i => i.status === 'overdue').map(i => i.id).sort()
  const last = dossiers[0]
  if (!due.length || !last || last.status === 'failed') return null
  const paid = [...last.invoice_ids].sort()
  return paid.length === due.length && paid.every((id, k) => id === due[k]) ? last : null
}

/** Un dossier se demande dès qu'un loyer est impayé, sauf si le dernier couvre déjà les mêmes. */
export function canRequestDossier(dossiers: ReadonlyArray<RecoveryDossier>, invoices: ReadonlyArray<Debt> | null | undefined): boolean {
  return (invoices ?? []).some(i => i.status === 'overdue') && !dossierForDebt(dossiers, invoices)
}

/** Ligne sous la date d'un dossier. */
export function dossierLine(d: RecoveryDossier): string {
  if (d.status === 'failed') {
    if (!d.fee) return "Le PDF n'a pas pu être préparé."
    return d.refunded ? `Pas préparé : ${formatFcfa(d.fee)} rendus sur votre solde.` : `Pas préparé : ${formatFcfa(d.fee)} vont être rendus.`
  }
  return `${d.invoices_count} ${d.invoices_count > 1 ? 'loyers impayés' : 'loyer impayé'} · ${formatFcfa(d.total_arrears)}`
}
