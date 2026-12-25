import type { Component } from 'vue'
import { Building2, Droplets, Ellipsis, KeyRound, PaintRoller, TriangleAlert, Users, Volume2, Wrench, Zap } from '@lucide/vue'
import type { SignalType } from '~/types/tenant'

/** Un pictogramme par type de problème, le même que dans la fenêtre de déclaration. */
const SIGNAL_ICON: Partial<Record<SignalType, Component>> = {
  maintenance_plomberie: Droplets,
  maintenance_electricite: Zap,
  maintenance_serrurerie: KeyRound,
  maintenance_peinture: PaintRoller,
  maintenance_autre: Wrench,
  infrastructure_commune: Building2,
  nuisance_sonore: Volume2,
  dispute_neighbor: Users,
  insalubrite: TriangleAlert,
  autre: Ellipsis
}
export function signalIcon(type: SignalType): Component {
  return SIGNAL_ICON[type] ?? TriangleAlert
}
