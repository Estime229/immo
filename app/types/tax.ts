/** Dossier fiscal du propriétaire (`/finance/tax/*`) : ce que la page Impôts lit et envoie. Montants en francs entiers, taux en %. */
export type TaxLandType = 'built' | 'unbuilt'
export type TaxpayerType = 'individual' | 'business'
export type TaxEntryKind = 'rent_income' | 'withholding' | 'tfu_notice' | 'tfu_paid_by_tenant' | 'irf_paid' | 'tfu_paid'
export type TaxDocumentKind = 'rent-statement' | 'premises-statement'

export interface TaxItem {
  /** `property:<id>` ou `unit:<id>` (logement sans bien parent). */
  key: string
  kind: 'property' | 'unit'
  id: string
  name: string
  city_id: string | null
  city_name: string | null
  /** Absent tant que rien n'a été réglé pour ce bien. */
  setting_id: string | null
  included: boolean
  land_type: TaxLandType
  rental_value: number | null
  tfu_rate_override: number | null
  units_count: number
  occupied_units_count: number
  collected_rent: number
  manual_rent: number
  tfu: {
    base: number | null
    base_origin: 'rental_value' | 'collected_rent_estimate' | 'unknown'
    rate: number | null
    estimate: number | null
    notice_amount: number | null
    amount: number | null
  }
}

export interface TaxTenant {
  tenant_id: string | null
  name: string
  item_key: string | null
  unit_name: string | null
  source: 'immo' | 'manual'
  /** `null` : le propriétaire ne l'a pas dit. */
  withholds: boolean | null
  rent_total: number
  included: boolean
}

export interface TaxEntry {
  id: string
  kind: TaxEntryKind
  item_setting_id: string | null
  amount: number
  occurred_on: string | null
  tenant_label: string | null
  note: string | null
}

export interface TaxIrf {
  base_total: number
  rate: number
  fixed_fee: number
  fixed_fee_label: string | null
  gross: number
  withheld_total: number
  net_due: number
  paid: number
  remaining: number
  installments: { count: number; amount: number; basis: 'previous_year' | 'current_estimate' | 'none' }
}

export interface TaxTfu {
  total: number
  unknown_items: number
  paid_by_tenant: number
  paid: number
  remaining: number
}

export interface TaxDeadline {
  code: string
  tax: 'irf' | 'tfu'
  label: { fr: string; en?: string }
  help: { fr: string; en?: string }
  due_date: string
  status: 'done' | 'overdue' | 'upcoming' | 'not_applicable'
  done_at: string | null
}

export interface TaxDossier {
  year: number
  /** `null` : aucun barème pour l'année, rien ne peut être estimé. */
  rule_set: { label: string; valid_from: string; valid_to: string | null; legal_source: string | null } | null
  taxpayer_type: TaxpayerType | null
  items: TaxItem[]
  tenants: TaxTenant[]
  manual_entries: TaxEntry[]
  irf: TaxIrf | null
  tfu: TaxTfu | null
  deadlines: TaxDeadline[]
  exposure: { late_rate: number; after_notice_rate: number } | null
  missing_info: { code: string; message: { fr: string; en?: string }; target: string | null }[]
}

export interface TaxProfile {
  enabled: boolean
  taxpayer_type: TaxpayerType | null
  reminders_enabled: boolean
  reminder_days_before: number
  suggested_taxpayer_type?: TaxpayerType | null
}

export interface TaxItemPatch {
  included?: boolean
  land_type?: TaxLandType | null
  rental_value?: number | null
  tfu_rate_override?: number | null
}

export interface TaxEntryInput {
  kind: TaxEntryKind
  amount: number
  item_setting_id?: string | null
  occurred_on?: string | null
  tenant_label?: string | null
  note?: string | null
}
