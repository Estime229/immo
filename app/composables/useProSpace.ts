import type { Component } from 'vue'
import {
  CircleHelp,
  Building2,
  Calculator,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FolderOpen,
  Handshake,
  Landmark,
  LayoutGrid,
  MessageSquare,
  ScrollText,
  TriangleAlert,
  UserRound,
  UserCog,
  UsersRound,
  Wallet,
  Wrench
} from '@lucide/vue'
import { isProAdvanced, TENANT_TABS, type ProNavItem, type TenantCounts, type TenantTabKey } from '~/utils/proNav'

export interface ProNavEntry extends ProNavItem {
  icon: Component
  label: string
  count: string
}

/**
 * Menu rangé par métier ; le compte (profil, guide) passe en fin de menu, comme dans l'admin.
 *
 * Audit UX : 18 entrées, c'était trop pour un propriétaire qui débute.
 * - Demandes, Visites et Candidatures, trois étapes d'un même parcours, sont
 *   réunies sous « Candidats » ; ses trois vues sont des onglets du menu (layouts/pro.vue, `subTabs`).
 * - Artisans (`advanced`) est masquée en V1, décision
 *   produit (Équipe est revenue au menu le 23/12/2026) : voir `useProAdvanced()`. Le menu se lit via `visibleNavGroups()`.
 * - Mandats (`hidden`) est retirée dans tous les cas : voir `ProNavItem.hidden` (utils/proNav.ts).
 */
export const NAV_GROUPS: ReadonlyArray<{ header: string; items: readonly ProNavEntry[] }> = [
  {
    header: '',
    items: [
      { key: 'apercu', to: '/pro', icon: LayoutGrid, label: 'Accueil', count: '' }
    ]
  },
  {
    header: 'Biens',
    items: [
      { key: 'biens', to: '/pro/biens', icon: Building2, label: 'Mes biens', count: '' },
      { key: 'tarifs', to: '/pro/tarifs', icon: CalendarRange, label: 'Tarifs et disponibilité', count: '' },
      { key: 'documents', to: '/pro/documents', icon: FolderOpen, label: 'Documents', count: '' }
    ]
  },
  {
    header: 'Activité locative',
    items: [
      // Ouvre le premier onglet du parcours ; reste allumée sur les deux autres.
      { key: 'locataires', to: TENANT_TABS[0].to, alsoActiveOn: TENANT_TABS.slice(1).map(t => t.to), icon: UsersRound, label: 'Candidats', count: '' },
      { key: 'reservations', to: '/pro/reservations', icon: CalendarDays, label: 'Séjours', count: '' },
      { key: 'baux', to: '/pro/baux', icon: ScrollText, label: 'Baux', count: '' },
      { key: 'edl', to: '/pro/edl', icon: ClipboardCheck, label: 'États des lieux', count: '' }
    ]
  },
  {
    header: 'Équipe et partenaires',
    items: [
      { key: 'equipe', to: '/pro/equipe', icon: UserCog, label: 'Équipe', count: '' },
      // Retirée du menu même avec le drapeau (version limitée aux propriétaires) : voir `ProNavItem.hidden`, utils/proNav.ts.
      // L'entrée reste ici pour que /pro/mandats, ouverte par son URL, garde son titre.
      { key: 'mandats', to: '/pro/mandats', icon: Handshake, label: 'Mandats', count: '', hidden: true },
      { key: 'artisans', to: '/pro/artisans', icon: Wrench, label: 'Artisans', count: '', advanced: true }
    ]
  },
  {
    header: 'Suivi',
    items: [
      { key: 'wallet', to: '/pro/wallet', icon: Wallet, label: 'Solde et retraits', count: '' },
      { key: 'comptabilite', to: '/pro/comptabilite', icon: Calculator, label: 'Comptabilité', count: '' },
      { key: 'impots', to: '/pro/impots', icon: Landmark, label: 'Impôts', count: '' },
      { key: 'signalements', to: '/pro/signalements', icon: TriangleAlert, label: 'Signalements', count: '' },
      { key: 'messages', to: '/pro/messages', icon: MessageSquare, label: 'Messages', count: '' }
    ]
  },
  {
    header: 'Compte',
    items: [
      { key: 'profil', to: '/pro/profil', icon: UserRound, label: 'Profil', count: '' },
      { key: 'guide', to: '/pro/guide', icon: CircleHelp, label: 'Aide', count: '' }
    ]
  }
]

/**
 * `demandes`, `visites`, `candidatures` restent : le titre d'onglet du
 * navigateur garde le nom de l'onglet ouvert, l'en-tête affiche « Candidats ».
 */
export const PAGE_TITLES: Record<string, string> = {
  apercu: 'Accueil', profil: 'Profil', guide: 'Aide', biens: 'Mes biens', tarifs: 'Tarifs et disponibilité',
  documents: 'Documents', locataires: 'Candidats', demandes: 'Demandes', visites: 'Visites', candidatures: 'Candidatures',
  reservations: 'Séjours', baux: 'Baux', edl: 'États des lieux', equipe: 'Équipe', mandats: 'Mandats',
  artisans: 'Artisans', wallet: 'Solde', comptabilite: 'Comptabilité', impots: 'Impôts', signalements: 'Signalements', messages: 'Messages',
  addBien: 'Ajouter un bien', newBail: 'Créer un bail', bienFiche: 'Fiche du bien'
}

/**
 * Interrupteur V1 (décision produit) : Artisans sort du
 * menu tant que `NUXT_PUBLIC_PRO_ADVANCED` ne vaut pas `true` (Mandats en sort toujours : `hidden`). Les pages restent
 * accessibles par leur URL — les notifications et alertes y mènent.
 */
export function useProAdvanced() {
  const config = useRuntimeConfig()
  return computed(() => isProAdvanced(config.public.proAdvanced))
}

/**
 * Compteurs des onglets « Candidats », partagés entre le layout (badge cumulé
 * du menu, chargé une fois) et les onglets du layout pro. Chaque page met à jour le sien
 * après ses propres chargements : une candidature retenue ou une visite
 * confirmée se voit tout de suite dans les onglets, sans rappel de l'API.
 */
export function useProTenantCounts() {
  const counts = useState<TenantCounts>('proTenantCounts', () => ({}))
  function set(key: TenantTabKey, n: number) {
    if (counts.value[key] === n) return
    counts.value = { ...counts.value, [key]: n }
  }
  return { counts, set }
}

export function useProModal() {
  return useState<'' | 'retrait' | 'recharge' | 'invite' | 'unite' | 'promo' | 'artisanReq' | 'payerIntervention'>('proModal', () => '')
}

/**
 * Recharge ouverte depuis le paiement d'une intervention : montant manquant proposé, puis retour
 * au paiement une fois la recharge confirmée. `null` : recharge libre depuis le portefeuille.
 */
export function useProRechargeContext() {
  return useState<{ missing: number } | null>('proRechargeContext', () => null)
}

/** Demande d'intervention (`ArtisanRequestSummary.id`) ciblée par la modale de paiement — même motif que `useArtisanModalTarget()`. */
export function useProModalTarget() {
  return useState<string | null>('proModalTargetId', () => null)
}

/**
 * Signalement d'origine d'une demande d'intervention (Lot 54) : la modale
 * « Demander une intervention » arrive pré-remplie (logement, description) et,
 * une fois la demande créée, fait passer le signalement « Pris en charge » avec
 * l'artisan en assigné. `signalId` est aussi envoyé dans `POST /artisan-requests`
 * (audit UX, migration 014) : l'API relie les deux et transmet les photos du
 * signalement à l'artisan, en plus de son texte déjà repris dans `description`.
 */
export function useArtisanReqPrefill() {
  return useState<{ unitId: string; description: string; signalId: string; signalStatus: string } | null>('artisanReqPrefill', () => null)
}

