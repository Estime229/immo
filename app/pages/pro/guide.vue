<script setup lang="ts">
import { ArrowRight, ClipboardCheck, Flag, Landmark, ShieldCheck, Users, Wallet } from '@lucide/vue'

definePageMeta({ layout: 'pro' })

/**
 * Page Aide de l'espace pro : WhatsApp d'abord, puis des fiches de deux phrases au plus, qui ne
 * décrivent que ce que l'application fait aujourd'hui. Même format que l'aide du locataire.
 */
/* Rubriques avancées masquées du menu en V1 (voir useProAdvanced) : le guide ne doit pas
   renvoyer vers des pages que le menu ne montre pas. */
const proAdvanced = useProAdvanced()

const ALL_GUIDE_CARDS = [
  {
    icon: Users,
    title: 'Mandats et équipe',
    text: "Chaque membre de l'équipe n'agit que sur les biens que vous lui confiez. Un agent sous mandat gère seulement les biens où vous l'avez désigné.",
    link: { to: '/pro/equipe', label: 'Gérer mon équipe' },
    advanced: true
  },
  {
    icon: Landmark,
    title: 'La caution gardée par Bayo',
    text: "Le bail devient actif quand le locataire paie la caution et l'avance. La caution ne vient pas sur votre solde : Bayo la garde pendant tout le bail.",
    link: { to: '/pro/baux', label: 'Voir mes locations' }
  },
  {
    icon: ShieldCheck,
    title: 'La retenue de garantie des artisans',
    text: "Vous payez depuis votre solde : l'artisan reçoit une partie tout de suite, Bayo garde le reste jusqu'à la fin de la garantie. Un problème avant cette date ? Signalez-le.",
    link: { to: '/pro/artisans', label: 'Mes interventions' }
  },
  {
    icon: Wallet,
    title: 'Le portefeuille et les retraits',
    text: "Vos loyers arrivent sur votre solde et se retirent vers Mobile Money (MTN ou Moov) dès 500 FCFA. Bayo valide chaque retrait avant le virement.",
    link: { to: '/pro/wallet', label: 'Ouvrir mon portefeuille' }
  },
  {
    icon: ClipboardCheck,
    title: 'Baux et états des lieux',
    text: "Un bail s'envoie pour signature, puis devient actif au paiement de la caution et de l'avance. L'état des lieux d'entrée, signé des deux côtés, sert de référence à la sortie.",
    link: { to: '/pro/edl', label: 'États des lieux' }
  },
  {
    icon: Flag,
    title: 'Signalements de vos locataires',
    text: "Un problème signalé par un locataire arrive dans Signalements. Prenez-le en charge, faites venir un artisan si besoin, puis marquez-le résolu.",
    link: { to: '/pro/signalements', label: 'Voir les signalements' }
  }
]

/**
 * Cartes affichées. Sans le drapeau, la carte « Mandats et équipe » disparaît, et la carte de la
 * retenue des artisans reste (une intervention se lance toujours depuis Signalements) mais
 * renvoie vers Signalements plutôt que vers la page Artisans, absente du menu.
 */
const GUIDE_CARDS = computed(() => ALL_GUIDE_CARDS
  .filter(c => proAdvanced.value || !c.advanced)
  .map(c => (!proAdvanced.value && c.link.to === '/pro/artisans')
    ? { ...c, link: { to: '/pro/signalements', label: 'Voir les signalements' } }
    : c))
</script>

<template>
  <div class="max-w-[960px] animate-[im-fade_.3s_ease_backwards]">
    <LayoutHelpCard class="mb-4.5" />
    <div class="grid grid-cols-1 gap-4.5 sm:grid-cols-2">
      <section v-for="g in GUIDE_CARDS" :key="g.title" class="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-white p-5.5">
        <span class="grid h-[42px] w-[42px] place-items-center rounded-md bg-green-50 text-green-700"><component :is="g.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" /></span>
        <h2 class="mb-0 mt-3.5 text-[16px] font-bold">{{ g.title }}</h2>
        <p class="mb-0 mt-1.5 flex-1 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ g.text }}</p>
        <NuxtLink :to="g.link.to" class="mt-3.5 inline-flex min-h-11 items-center gap-1 self-start text-[15px] font-bold text-green-700">
          {{ g.link.label }} <ArrowRight class="h-4 w-4" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
      </section>
    </div>
    <LayoutGuideRestore space="pro" home="/pro" class="mt-4.5" />
  </div>
</template>
