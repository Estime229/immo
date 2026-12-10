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
      { to: '/louer', label: 'Louer votre bien' },
      { to: { path: '/louer', hash: '#tarifs' }, label: 'Tarifs' },
      { to: '/kyc', label: 'Vérification du compte' }
    ]
  },
  {
    title: 'Bayo',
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
  <footer class="relative mt-[60px] overflow-hidden bg-green-900">
    <div class="pointer-events-none absolute inset-x-0 -bottom-[3.5vw] flex select-none justify-center">
      <span
        class="font-display font-extrabold leading-[.8] tracking-[-.04em] text-transparent"
        style="font-size: 19vw; -webkit-text-stroke: 1.5px rgba(255,255,255,.09)"
      >Bayo</span>
    </div>

    <div class="relative mx-auto grid max-w-[1240px] grid-cols-1 gap-7 px-8 pt-14 sm:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <div>
        <div class="flex items-center gap-2.5">
          <img src="/images/logo.png" alt="Bayo" class="h-[30px] w-[30px] rounded-[9px]" width="30" height="30">
          <span class="font-display text-2xl font-extrabold tracking-[-.03em] text-white">Bayo</span>
        </div>
        <p class="mb-0 mt-4 font-display text-[19px] font-bold tracking-[-.02em] text-white">Louez sans vous faire avoir</p>
        <p class="mb-0 mt-[26px] text-[13px] font-black uppercase tracking-label text-white/50">Adresse</p>
        <p class="mb-0 mt-[9px] text-[15px] leading-[1.6] text-white/[.82]">
          <template v-for="(line, i) in IMMO_CONTACT.addressLines" :key="line">{{ line }}<br v-if="i < IMMO_CONTACT.addressLines.length - 1"></template>
        </p>
        <!-- Plus d'adresse e-mail publique (décision produit) : le formulaire de contact la remplace. -->
        <NuxtLink to="/contact" class="mt-2.5 inline-flex items-center gap-2 text-[15px] text-white/[.82] transition-colors hover:text-white">
          <MessageCircle class="h-4 w-4" :stroke-width="1.9" />Nous écrire
        </NuxtLink>
        <div class="mt-[26px] flex w-fit items-center gap-2 rounded-md border border-white/[.22] px-3.5 py-2.5">
          <ShieldCheck class="h-4 w-4 text-white/90" :stroke-width="1.9" />
          <span class="text-[13px] font-black leading-[1.15] tracking-[.02em] text-white/90">CAUTION<br>GARDÉE PAR BAYO</span>
        </div>
      </div>

      <div v-for="col in columns" :key="col.title">
        <p class="mb-5 mt-0 text-[16px] font-bold text-white">{{ col.title }}</p>
        <NuxtLink
          v-for="(link, i) in col.links"
          :key="col.title + i"
          :to="link.to"
          class="mb-4 block w-fit text-[15px] text-white/[.72] transition-colors hover:text-white"
        >{{ link.label }}</NuxtLink>
      </div>
    </div>

    <div class="relative mx-auto mt-10 flex max-w-[1240px] flex-wrap items-center justify-between gap-[18px] px-8 pb-[30px] pt-10">
      <p class="m-0 font-display text-[16px] font-bold text-white/90">Bayo © {{ year }}</p>
      <div class="flex flex-wrap items-center gap-6">
        <NuxtLink :to="{ path: '/legal', query: { doc: 'mentions' } }" class="text-[15px] text-white/[.72] transition-colors hover:text-white">Mentions légales</NuxtLink>
        <NuxtLink :to="{ path: '/legal', query: { doc: 'confidentialite' } }" class="text-[15px] text-white/[.72] transition-colors hover:text-white">Confidentialité</NuxtLink>
      </div>
    </div>
  </footer>
</template>
