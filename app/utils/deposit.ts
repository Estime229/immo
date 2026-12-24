import type { Deposit, DepositInvoice, DepositPerson } from '../types/deposit'
import { formatFcfa } from '../composables/useProperties'
import { frDate } from './dates'
import type { HomeTodo } from './homeTodos'

/** Où en est la caution : une phrase, la suite, et la seule action à mettre en avant. */
export interface DepositSituation { text: string; hint: string; action: 'inventory' | 'claim' | 'answer' | null }

export const CLAIM_REASON_MIN = 10
export const CLAIM_PHOTOS_MAX = 10

export function depositDay(iso: string | null | undefined): string {
  return iso ? frDate(iso, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}

export function depositPersonName(p: DepositPerson | null | undefined, fallback: string): string {
  return `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || fallback
}

export function depositPlace(d: Pick<Deposit, 'unit' | 'property'>): string {
  return [d.unit?.name, d.property?.name].filter(Boolean).join(' — ') || 'Logement supprimé'
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Versé au locataire : la caution rendue et les loyers payés d'avance non utilisés. */
export function tenantRefund(d: Pick<Deposit, 'refunded_amount' | 'unused_rent_amount'>): number {
  return (d.refunded_amount ?? 0) + d.unused_rent_amount
}

/** Le délai du propriétaire court encore. Passé, l'API verse la caution dans l'heure. */
export function canClaim(d: Pick<Deposit, 'status' | 'claim_deadline'>, now: Date = new Date()): boolean {
  return d.status === 'claim_window' && !!d.claim_deadline && new Date(d.claim_deadline) > now
}

/** Rendre toute la caution : possible à chaque étape, tant que rien n'est versé. */
export function canRelease(d: Pick<Deposit, 'status'>): boolean {
  return d.status !== 'settled'
}

export function ownerDepositSituation(d: Deposit, tenant: string, now: Date = new Date()): DepositSituation {
  const deposit = formatFcfa(d.deposit_amount)
  switch (d.status) {
    case 'awaiting_inventory': return {
      text: "Il reste l'état des lieux de sortie à signer.",
      hint: `Vous aurez ensuite 7 jours pour demander une retenue sur la caution (${deposit}). Sans état des lieux signé, ce délai commence le ${depositDay(d.inventory_deadline)}.`,
      action: 'inventory'
    }
    case 'claim_window': return canClaim(d, now)
      ? { text: `La caution (${deposit}) sera rendue après le ${depositDay(d.claim_deadline)}.`, hint: "Un dégât ou un loyer impayé ? Demandez une retenue d'ici là.", action: 'claim' }
      : { text: `La caution (${deposit}) est en cours de restitution.`, hint: 'Le délai pour demander une retenue est passé.', action: null }
    case 'claimed': return {
      text: `Vous demandez ${formatFcfa(d.claim?.amount ?? 0)} sur la caution.`,
      hint: `Réponse de ${tenant} attendue jusqu'au ${depositDay(d.claim?.response_deadline)}. En cas de refus, ou sans réponse, l'équipe Ekaaro décide.`,
      action: null
    }
    case 'disputed': return {
      text: `L'équipe Ekaaro étudie votre demande de ${formatFcfa(d.claim?.amount ?? 0)}.`,
      hint: `${d.claim?.tenant_response ? 'La retenue a été refusée.' : "Votre locataire n'a pas répondu à temps."} Vous recevrez la décision par notification et par e-mail.`,
      action: null
    }
    case 'settled': {
      const retained = d.retained_amount ?? 0
      if (!retained) return { text: `La caution a été rendue le ${depositDay(d.settled_at)}.`, hint: d.outcome === 'decided' ? "L'équipe Ekaaro n'a pas accordé la retenue." : `${capitalize(tenant)} a reçu ${formatFcfa(d.refunded_amount ?? 0)}.`, action: null }
      return { text: `${formatFcfa(retained)} de la caution sont sur votre solde.`, hint: d.refunded_amount ? `Le reste, ${formatFcfa(d.refunded_amount)}, a été rendu à ${tenant}.` : 'La retenue couvre toute la caution.', action: null }
    }
  }
}

/** `inventoryReady` : l'état des lieux de sortie attend la signature du locataire. */
export function tenantDepositSituation(d: Deposit, o: { inventoryReady?: boolean } = {}, now: Date = new Date()): DepositSituation {
  const deposit = formatFcfa(d.deposit_amount)
  switch (d.status) {
    case 'awaiting_inventory': return {
      text: o.inventoryReady ? "L'état des lieux de sortie attend votre signature." : "Il reste l'état des lieux de sortie à signer.",
      hint: `Le propriétaire a ensuite 7 jours pour demander une retenue. Sans demande, votre caution (${deposit}) vous est rendue en entier.`,
      action: o.inventoryReady ? 'inventory' : null
    }
    case 'claim_window': return canClaim(d, now)
      ? { text: `Votre caution (${deposit}) vous sera rendue après le ${depositDay(d.claim_deadline)}.`, hint: "Si le propriétaire demande une retenue d'ici là, vous pourrez l'accepter ou la refuser.", action: null }
      : { text: `Votre caution (${deposit}) est en cours de restitution.`, hint: 'Elle arrive sur votre solde.', action: null }
    case 'claimed': return {
      text: `Le propriétaire demande ${formatFcfa(d.claim?.amount ?? 0)} sur votre caution.`,
      hint: `Acceptez ou refusez jusqu'au ${depositDay(d.claim?.response_deadline)}. Sans réponse, l'équipe Ekaaro décide.`,
      action: 'answer'
    }
    case 'disputed': return {
      text: `L'équipe Ekaaro étudie la retenue demandée : ${formatFcfa(d.claim?.amount ?? 0)}.`,
      hint: `${d.claim?.tenant_response ? 'Votre refus est enregistré.' : "Vous n'avez pas répondu à temps."} Vous recevrez la décision par notification et par e-mail.`,
      action: null
    }
    case 'settled': {
      const received = tenantRefund(d)
      const retained = d.retained_amount ?? 0
      return {
        text: d.refunded_amount ? `Votre caution a été rendue le ${depositDay(d.settled_at)}.` : 'La retenue couvre toute votre caution.',
        hint: [received ? `${formatFcfa(received)} sont arrivés sur votre solde.` : '', retained && d.refunded_amount ? `Retenue : ${formatFcfa(retained)}.` : ''].filter(Boolean).join(' '),
        action: null
      }
    }
  }
}

/** Une ligne pour la liste des cautions du locataire. */
export function tenantDepositLine(d: Deposit): string {
  switch (d.status) {
    case 'awaiting_inventory': return 'État des lieux de sortie à signer'
    case 'claim_window': return `Rendue après le ${depositDay(d.claim_deadline)}`
    case 'claimed': return 'Retenue demandée : à vous de répondre'
    case 'disputed': return "L'équipe Ekaaro étudie la retenue"
    case 'settled': return `Réglée le ${depositDay(d.settled_at)}`
  }
}

/* ---- Demande de retenue ---- */

/** Ce que la fenêtre a saisi : loyers cochés, et le reste (dégâts, charges). */
export interface ClaimDraft { invoices: DepositInvoice[]; other: number; reason: string; photos: number }

export function claimTotal(c: Pick<ClaimDraft, 'invoices' | 'other'>): number {
  return c.invoices.reduce((sum, i) => sum + i.amount, 0) + c.other
}

/** Motif envoyé quand seuls des loyers sont retenus : la facture suffit, rien à rédiger. */
export function rentReason(invoices: DepositInvoice[]): string {
  const days = invoices.map(i => depositDay(i.due_date))
  const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} et ${days.at(-1)}` : days[0] ?? ''
  return `${invoices.length > 1 ? 'Loyers impayés' : 'Loyer impayé'} : ${list}.`
}

/** Ce qui empêche d'envoyer, ou '' si tout y est. Rien de saisi : pas de reproche, le bouton suffit. */
export function claimProblem(c: ClaimDraft, deposit: number): string {
  const total = claimTotal(c)
  if (total > deposit) return `La retenue ne peut pas dépasser la caution : ${formatFcfa(deposit)}.`
  if (c.other > 0 && c.reason.trim().length < CLAIM_REASON_MIN) return 'Expliquez la retenue en quelques mots.'
  if (c.other > 0 && !c.photos) return 'Ajoutez au moins une photo.'
  return ''
}

/* ---- « À faire » des accueils ---- */

function dayMonth(iso: string | null | undefined): string {
  return iso ? frDate(iso, { day: 'numeric', month: 'long' }) : ''
}

/** Le locataire doit répondre à une retenue. */
export function tenantDepositTodos(list: Deposit[]): HomeTodo[] {
  return list.filter(d => d.viewer_role === 'tenant' && d.status === 'claimed').map(d => ({
    key: `deposit-${d.id}`,
    label: `Retenue demandée sur votre caution : ${formatFcfa(d.claim?.amount ?? 0)}`,
    hint: `${depositPlace(d)} · réponse jusqu'au ${dayMonth(d.claim?.response_deadline)}`,
    cta: 'Répondre',
    to: `/locataire/bail?lease=${d.lease_id}`
  }))
}

/** Le propriétaire a un état des lieux de sortie à faire, ou un délai qui court. */
export function ownerDepositTodos(list: Deposit[], now: Date = new Date()): HomeTodo[] {
  return list.filter(d => d.viewer_role !== 'tenant').flatMap((d): HomeTodo[] => {
    const base = { key: `deposit-${d.id}`, to: `/pro/baux/${d.lease_id}` }
    const who = depositPersonName(d.tenant, 'Locataire')
    if (d.status === 'awaiting_inventory') return [{ ...base, label: "Faire l'état des lieux de sortie", hint: `${who} · ${depositPlace(d)}`, cta: 'Ouvrir' }]
    if (canClaim(d, now)) return [{ ...base, label: 'Caution : une retenue à demander\u00a0?', hint: `${who} · jusqu'au ${dayMonth(d.claim_deadline)}, sinon elle est rendue en entier`, cta: 'Voir' }]
    return []
  })
}
