<script setup lang="ts">
import { MessageCircle, ShieldCheck } from '@lucide/vue'
import { IMMO_CONTACT } from '~/utils/contact'

/**
 * Pied de page public. L'adresse vient de `IMMO_CONTACT` (même source que /contact :
 * le pied de page affichait une autre adresse). Retirés : icônes « Nous suivre » sans lien et
 * badge « Loi 2022-30 » sans source. Les liens légaux ouvrent le bon onglet (`?doc=`).
 */
const FOOTER_COLUMNS = [
  {
    title: 'Louer',
    links: [
      { to: '/recherche', label: 'Rechercher un logement' },
      { to: '/favoris', label: 'Mes favoris' },
      { to: '/faq', label: 'Questions fréquentes' },
      { to: '/connexion', label: 'Créer un compte', guestOnly: true }
    ]
  },
  {
    title: 'Propriétaires',
    links: [
      { to: '/louer', label: 'Mettre en location' },
      { to: { path: '/louer', hash: '#tarifs' }, label: 'Tarifs' },
      { to: '/kyc', label: 'Vérification du compte' }
    ]
  },
  {
    title: 'Ekaaro',
    links: [
      { to: '/contact', label: 'Nous contacter' },
      { to: { path: '/legal', query: { doc: 'conditions' } }, label: "Conditions d'utilisation" },
      { to: { path: '/legal', query: { doc: 'confidentialite' } }, label: 'Confidentialité' },
      { to: { path: '/legal', query: { doc: 'mentions' } }, label: 'Mentions légales' }
    ]
  }
]

/** « Créer un compte » renvoie un visiteur connecté vers son espace (middleware guest-only) : masqué pour lui. */
const user = useAuthUser()
const columns = computed(() => FOOTER_COLUMNS.map(col => ({
  ...col,
  links: col.links.filter(link => !('guestOnly' in link && link.guestOnly && user.value))
})))

const year = new Date().getFullYear()
</script>

<template>
  <!-- Pied de page sur le modèle de Veep : grand logo, titres de colonnes en capitales, filigrane plein. -->
  <footer class="relative mt-[72px] overflow-hidden bg-green-950">
    <div class="pointer-events-none absolute inset-x-0 -bottom-[4.5vw] flex select-none justify-center" aria-hidden="true">
      <span class="font-display font-extrabold leading-[.8] tracking-[-.05em] text-white/[.045]" style="font-size: 21vw">ekaaro</span>
    </div>

    <div class="relative mx-auto max-w-[1240px] px-[26px] pt-14">
      <div class="flex flex-col gap-6 border-b border-white/[.12] pb-10 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-3.5">
          <img src="/images/logo.png" alt="" class="h-12 w-12 rounded-[13px]" width="48" height="48">
          <span class="font-display text-[44px] font-extrabold leading-none tracking-[-.045em] text-white">ekaaro</span>
        </div>
        <div class="flex w-fit items-center gap-2.5 rounded-pill bg-white/[.08] px-4 py-2.5">
          <ShieldCheck class="h-[18px] w-[18px] text-clay-300" :stroke-width="2" />
          <span class="text-[14px] font-bold text-white/90">Caution gardée par Ekaaro pendant tout le bail</span>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-9 pt-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p class="m-0 text-[12.5px] font-extrabold uppercase tracking-[.08em] text-white">Adresse</p>
          <p class="mb-0 mt-4 text-[15px] leading-[1.6] text-white/70">
            <template v-for="(line, i) in IMMO_CONTACT.addressLines" :key="line">{{ line }}<br v-if="i < IMMO_CONTACT.addressLines.length - 1"></template>
          </p>
          <!-- Plus d'adresse e-mail publique (décision produit) : le formulaire de contact la remplace. -->
          <NuxtLink to="/contact" class="mt-3 inline-flex items-center gap-2 text-[15px] text-white/70 transition-colors hover:text-white">
            <MessageCircle class="h-4 w-4" :stroke-width="1.9" />Nous écrire
          </NuxtLink>
        </div>

        <div v-for="col in columns" :key="col.title">
          <p class="m-0 text-[12.5px] font-extrabold uppercase tracking-[.08em] text-white">{{ col.title }}</p>
          <NuxtLink
            v-for="(link, i) in col.links"
            :key="col.title + i"
            :to="link.to"
            class="mt-4 block w-fit text-[15px] text-white/70 transition-colors hover:text-white"
          >{{ link.label }}</NuxtLink>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-[18px] pb-[30px] pt-14 md:pb-[13vw]">
        <p class="m-0 text-[14px] font-bold text-white/60">© {{ year }} Ekaaro · Tous droits réservés</p>
        <div class="flex flex-wrap items-center gap-6">
          <NuxtLink :to="{ path: '/legal', query: { doc: 'mentions' } }" class="text-[14px] text-white/60 transition-colors hover:text-white">Mentions légales</NuxtLink>
          <NuxtLink :to="{ path: '/legal', query: { doc: 'confidentialite' } }" class="text-[14px] text-white/60 transition-colors hover:text-white">Confidentialité</NuxtLink>
        </div>
      </div>
    </div>
  </footer>
</template>
