<script setup lang="ts">
import { ArrowRight, ClipboardCheck, Lock, LogOut, ShieldCheck, Smartphone } from '@lucide/vue'
import { verificationLink } from '~/utils/kycStatus'

definePageMeta({ layout: 'locataire' })

/**
 * Page Aide du locataire : WhatsApp d'abord, puis des fiches de deux phrases au plus. Chaque phrase
 * décrit ce que l'application fait aujourd'hui, limites comprises.
 */
const { canAct: identityVerified } = useVerification()
const ALL_CARDS = [
  {
    icon: Smartphone,
    title: 'Payer le loyer ou un séjour',
    text: "Appuyez sur «\u00a0Payer\u00a0» : le paiement se fait par Mobile Money (MTN ou Moov), sans recharger avant. L'argent déjà sur votre portefeuille sert en premier.",
    link: { label: 'Ma location', to: '/locataire/bail' }
  },
  {
    icon: ShieldCheck,
    title: 'Vérifier mon identité',
    text: "Une pièce d'identité suffit. On vous la demande au moment de visiter, de candidater ou de réserver.",
    link: { label: 'Vérifier', to: verificationLink('/locataire/guide') },
    kyc: true
  },
  {
    icon: Lock,
    title: 'La caution gardée par Bayo',
    text: "Payée avec l'avance, elle est gardée par Bayo pendant tout le bail : ni vous ni le propriétaire n'y touchez. Sa restitution ne se fait pas encore dans l'application.",
    link: { label: 'Mes cautions', to: '/locataire/wallet' }
  },
  {
    icon: ClipboardCheck,
    title: "L'état des lieux",
    text: "Signé des deux côtés à l'entrée, il sert de référence à la sortie. Ne signez pas s'il ne correspond pas à ce que vous voyez.",
    link: { label: 'Mes états des lieux', to: '/locataire/edl' }
  },
  {
    icon: LogOut,
    title: 'Le préavis',
    text: "Le préavis ne met pas fin au bail tout de suite : le loyer reste dû jusqu'à sa fin (3 mois par défaut). Vous pouvez l'annuler tant que le bail court.",
    link: { label: 'Ma location', to: '/locataire/bail' }
  }
]
/* La fiche « Vérifier mon identité » disparaît une fois l'identité vérifiée. */
const HELP_CARDS = computed(() => ALL_CARDS.filter(c => !('kyc' in c) || !identityVerified.value))
</script>

<template>
  <div class="max-w-[880px] animate-[im-fade_.3s_ease_backwards]">
    <LayoutHelpCard class="mb-4.5" />
    <div class="grid grid-cols-1 gap-4.5 sm:grid-cols-2">
      <section v-for="g in HELP_CARDS" :key="g.title" class="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-white p-5.5">
        <div class="grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><component :is="g.icon" class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" /></div>
        <h2 class="mb-0 mt-3.5 text-[16px] font-bold">{{ g.title }}</h2>
        <p class="mb-0 mt-1.5 flex-1 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ g.text }}</p>
        <NuxtLink :to="g.link.to" class="mt-3.5 inline-flex min-h-11 items-center gap-1 self-start text-[15px] font-bold text-green-700">{{ g.link.label }} <ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /></NuxtLink>
      </section>
    </div>
    <LayoutGuideRestore space="locataire" home="/locataire" class="mt-4.5" />
  </div>
</template>
