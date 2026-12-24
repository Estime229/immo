import type { LeaseSummary } from '../types/tenant'
import type { Deposit } from '../types/deposit'
import { formatFcfa } from '../composables/useProperties'
import { frDate, frDayTime } from './dates'
import { tenantDepositSituation } from './deposit'
import { CANCEL_UNPAID_GRACE_HOURS, cancelUnpaidState, canTenantSign, entryBreakdown, invoiceView, leasePhase, nextPayableInvoice, noticeDepartureDate, sortInvoices } from './leases'

/**
 * « Ma location » : où en est le bail en une phrase, la suite, et la seule action mise en avant.
 * Un loyer en retard passe avant tout, puis un état des lieux à signer, puis la prochaine échéance.
 */
export type TenantLeaseAction = 'sign' | 'pay-entry' | 'pay-rent' | 'sign-inventory' | 'answer-deposit' | 'support' | 'search'
export interface TenantLeaseView { text: string; hint: string; action: TenantLeaseAction | null }

type Lease = Pick<LeaseSummary, 'status' | 'signed_at_tenant' | 'entry_paid_at' | 'renewal_intent' | 'renewal_intent_date' | 'notice_period' | 'planned_departure_date'
  | 'deposit_amount' | 'advance_target' | 'prepaid_target' | 'end_date' | 'invoices' | 'auto_debit_enabled' | 'next_billing_date'>

function longDate(iso: string): string {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long', year: 'numeric' })
}

export function lateInvoices(invoices: LeaseSummary['invoices'], now: Date = new Date()) {
  return sortInvoices(invoices).filter(i => invoiceView(i, now).tone === 'danger')
}

/** Ce qui reste à payer d'abord (le plus ancien en tête), puis l'historique du plus récent au plus ancien. */
export function tenantInvoices(invoices: LeaseSummary['invoices'], now: Date = new Date()) {
  const all = sortInvoices(invoices)
  const due = all.filter(i => invoiceView(i, now).payable)
  return [...due, ...all.filter(i => !due.includes(i)).reverse()]
}

/** `deposit` : `undefined` tant qu'on ne sait pas, `null` si Ekaaro n'a pas de caution à rendre (ancien bail). */
export function tenantLeaseView(l: Lease, o: { landlord: string; inventoryToSign?: 'entry' | 'exit' | null; deposit?: Deposit | null }, now: Date = new Date()): TenantLeaseView {
  const phase = leasePhase(l)
  const Landlord = o.landlord.charAt(0).toUpperCase() + o.landlord.slice(1)
  switch (phase) {
    case 'draft': return { text: `${Landlord} prépare votre bail.`, hint: 'Vous pourrez le lire et le signer ici dès son envoi.', action: null }
    case 'awaiting_tenant': return canTenantSign(l)
      ? { text: 'À vous de signer.', hint: `${Landlord} a déjà signé. Lisez le contrat, puis signez-le.`, action: 'sign' }
      : { text: 'Votre signature est enregistrée.', hint: '', action: null }
    case 'awaiting_entry': {
      const hint = !l.signed_at_tenant
        ? 'Le bail devient actif dès ce paiement.'
        : cancelUnpaidState(l, now)?.allowed
          ? 'Le délai de 72 h est passé : le propriétaire peut annuler ce bail à tout moment.'
          : `Payez avant le ${frDayTime(new Date(new Date(l.signed_at_tenant).getTime() + CANCEL_UNPAID_GRACE_HOURS * 3600000).toISOString())} : passé ce délai, le propriétaire pourra annuler le bail.`
      return { text: `Dernière étape : payer la caution et l'avance, ${formatFcfa(entryBreakdown(l).total)}.`, hint, action: 'pay-entry' }
    }
    case 'active': case 'notice': {
      const departure = noticeDepartureDate(l)
      const leaving = phase === 'notice' && departure ? `Départ prévu le ${longDate(departure)}` : ''
      const late = lateInvoices(l.invoices, now)
      if (late.length) {
        const total = formatFcfa(late.reduce((s, i) => s + (Number(i.amount) || 0), 0))
        return {
          text: late.length > 1 ? `${late.length} échéances en retard : ${total} à payer.` : `Une échéance en retard : ${total} à payer.`,
          hint: leaving ? `${leaving}. Les loyers restent dus jusque-là.` : late.length > 1 ? 'Commencez par la plus ancienne.' : `Elle était due le ${longDate(late[0]!.due_date)}.`,
          action: 'pay-rent'
        }
      }
      if (o.inventoryToSign) return { text: `L'état des lieux ${o.inventoryToSign === 'entry' ? "d'entrée" : 'de sortie'} attend votre signature.`, hint: leaving ? `${leaving}.` : 'Relisez-le pièce par pièce avant de signer.', action: 'sign-inventory' }
      const next = nextPayableInvoice(l.invoices, now)
      const nextText = next ? `Prochaine échéance : ${formatFcfa(Number(next.amount))}, le ${longDate(next.due_date)}.` : ''
      if (leaving) return { text: `${leaving}.`, hint: `${nextText || "Les loyers restent dus jusque-là."} Convenez de l'état des lieux de sortie avec ${o.landlord}.`, action: next ? 'pay-rent' : null }
      if (next) return { text: nextText, hint: l.auto_debit_enabled ? 'Elle sera prise sur votre solde ce jour-là. Vous pouvez aussi la payer maintenant.' : 'Vous pouvez la payer dès maintenant.', action: 'pay-rent' }
      return { text: "Rien à payer pour l'instant.", hint: l.next_billing_date ? `Prochaine échéance le ${longDate(l.next_billing_date)}.` : '', action: null }
    }
    case 'terminated': {
      const text = l.end_date ? `Bail terminé le ${longDate(l.end_date)}.` : 'Bail terminé.'
      if (o.deposit === undefined) return { text, hint: '', action: null }
      if (!o.deposit) return { text, hint: `Pour votre caution (${formatFcfa(Number(l.deposit_amount))}), écrivez au support : il organise sa restitution.`, action: 'support' }
      const d = tenantDepositSituation(o.deposit, { inventoryReady: o.inventoryToSign === 'exit' }, now)
      return { text: d.text, hint: d.hint, action: d.action === 'answer' ? 'answer-deposit' : d.action === 'inventory' ? 'sign-inventory' : null }
    }
    case 'cancelled_unpaid': return { text: 'Ce bail a été annulé.', hint: "La caution et l'avance n'ont pas été payées dans les 72 heures suivant votre signature.", action: 'search' }
    case 'withdrawn': return { text: 'Ce bail a été annulé avant votre signature.', hint: "Vous n'avez rien à payer.", action: 'search' }
    default: return { text: "La caution et l'avance sont payées, mais le bail n'est plus actif.", hint: 'Écrivez au support pour le rétablir.', action: 'support' }
  }
}
