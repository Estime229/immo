<script setup lang="ts">
import { ArrowRight, HandCoins, Handshake, Scale, ShieldCheck, Wallet } from '@lucide/vue'

definePageMeta({ layout: 'artisan' })

/** Page Aide de l'artisan : WhatsApp d'abord, puis des fiches de deux phrases au plus, fidèles à ce que fait l'application. */
const GUIDE = [
  {
    icon: HandCoins,
    title: 'Offre et prix',
    text: "Sur une demande de votre métier, proposez votre prix, une garantie (0 à 90 jours) et la part retenue. Une nouvelle offre remplace la précédente.",
    to: '/artisan/missions?tab=ouvertes',
    link: 'Postes ouverts'
  },
  {
    icon: ShieldCheck,
    title: 'Retenue de garantie',
    text: "Ne vous déplacez pas avant le paiement via Bayo. La part retenue vous est versée à la fin de la garantie, qui démarre quand vous marquez l'intervention terminée.",
    to: '/artisan/planning',
    link: 'À faire'
  },
  {
    icon: Scale,
    title: 'Litige et partage',
    text: "Pendant la garantie, un problème signalé gèle la part retenue. Chacun propose un partage ; sans accord, l'équipe Bayo peut trancher.",
    to: '/contact?sujet=Probl%C3%A8me%20de%20paiement',
    link: 'Contacter Bayo'
  },
  {
    icon: Wallet,
    title: 'Retraits',
    text: "Votre solde se retire vers Mobile Money depuis Facturation, dès 500 FCFA. Bayo valide chaque retrait avant le virement.",
    to: '/artisan/facturation',
    link: 'Facturation'
  },
  {
    icon: Handshake,
    title: 'Partenaires',
    text: "Une agence ou un propriétaire peut vous inviter comme artisan partenaire et vous réserver des demandes. Vous pouvez accepter, refuser ou arrêter à tout moment.",
    to: '/artisan/partenaires',
    link: 'Partenaires'
  }
]
</script>

<template>
  <div class="max-w-[900px] animate-[im-fade_.3s_ease_backwards]">
    <LayoutHelpCard class="mb-4.5" />
    <div class="grid grid-cols-1 gap-4.5 sm:grid-cols-2">
      <section v-for="g in GUIDE" :key="g.title" class="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-white p-5.5">
        <div class="grid h-[42px] w-[42px] place-items-center rounded-md bg-green-50 text-green-700">
          <component :is="g.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" aria-hidden="true" />
        </div>
        <h2 class="mb-0 mt-3.5 text-[16px] font-bold">{{ g.title }}</h2>
        <p class="mb-0 mt-1.5 flex-1 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ g.text }}</p>
        <NuxtLink :to="g.to" class="mt-3.5 inline-flex min-h-11 items-center gap-1 self-start text-[15px] font-bold text-green-700">
          {{ g.link }} <ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
        </NuxtLink>
      </section>
    </div>
    <LayoutGuideRestore space="artisan" home="/artisan" class="mt-4.5" />
  </div>
</template>
