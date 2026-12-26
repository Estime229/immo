<script setup lang="ts">
import { ArrowRight, Banknote, BadgeCheck, ClipboardCheck, House, Lock, UserRound } from '@lucide/vue'
import { isOwnerRole, ownerRoleOf, spaceName } from '~/utils/spaceSwitch'
import { REVIEW_DELAY } from '~/utils/kycStatus'

/**
 * Page « Mettre en location ». Ne dit que ce que l'application fait : pas de chiffres ni de
 * témoignages inventés, pas de taux de commission (l'API n'en publie aucun — GET /settings/public
 * ne contient que la TVA et les frais de recouvrement).
 */
const STEPS = [
  { tone: 'bg-tile-clay text-tile-clay-ink', icon: BadgeCheck, title: 'Vous faites vérifier votre compte', text: `Votre pièce d'identité ou votre permis suffit (et l'IFU et le RCCM si vous louez au nom d'une société). L'équipe Ekaaro valide ${REVIEW_DELAY} : vos annonces sont visibles une fois le compte validé.` },
  { tone: 'bg-tile-green text-tile-green-ink', icon: House, title: 'Vous publiez', text: 'Photos, loyer, caution et conditions de chaque logement, proposé en location au mois ou en séjour à la nuit. Votre vitrine publique regroupe vos annonces.' },
  { tone: 'bg-tile-sky text-tile-sky-ink', icon: UserRound, title: 'Vous choisissez', text: "Vous recevez les demandes de visite et les candidatures, et vous acceptez, proposez un autre horaire ou refusez. Seul un locataire à l'identité vérifiée peut signer le bail." },
  { tone: 'bg-tile-sun text-tile-sun-ink', icon: ClipboardCheck, title: 'Vous encaissez', text: 'Bail et état des lieux signés dans l\'application. Le loyer, payé depuis le portefeuille du locataire, arrive sur votre solde Ekaaro, retirable vers Mobile Money.' }
]

/**
 * Bandeau sombre sous la maquette (à la place des chiffres de Veep) : ce que l'application fait,
 * jamais un volume ou un taux qu'on ne peut pas prouver.
 */
const PROMISES = [
  { value: 'Caution', label: 'gardée par Ekaaro pendant le bail' },
  { value: 'Loyers', label: 'encaissés par Mobile Money' },
  { value: 'Bail', label: 'et état des lieux signés en ligne' },
  { value: 'Locataires', label: 'à l’identité vérifiée' }
]

/*
 * Avis de propriétaires — EXEMPLES INVENTÉS, en attendant de vrais avis : affichés en
 * développement seulement. De faux avis ou une fausse note visibles en production
 * tromperaient les visiteurs. Remplacer par de vrais témoignages (avec accord) avant
 * de retirer la condition `import.meta.dev`.
 */
const showSampleReviews = import.meta.dev
const SAMPLE_REVIEWS = [
  { name: 'Rodrigue A.', place: 'Cotonou', quote: "Le loyer arrive sur mon solde Ekaaro et je le retire vers Mobile Money depuis l'application. Je ne passe plus chez le locataire en fin de mois." },
  { name: 'Fifamè D.', place: 'Abomey-Calavi', quote: "L'état des lieux signé avec photos m'a évité une dispute à la sortie : tout était déjà écrit, et signé des deux côtés." },
  { name: 'Ismaël K.', place: 'Parakou', quote: 'Mes studios proposés en séjour se réservent en ligne. Je vois les dates prises sans passer dix coups de fil.' },
  { name: 'Mariam S.', place: 'Ouidah', quote: "La caution est chez Ekaaro : le locataire est rassuré, et je n'ai plus à justifier où elle se trouve." },
  { name: 'Agence Les Cocotiers', place: 'Porto-Novo', quote: "Les candidats ont déjà fait vérifier leur identité. On choisit plus vite, et sans mauvaise surprise." }
]
const SAMPLE_REVIEW_STATS = { landlords: 120, rating: '4,8' }
/** Couleur d'initiales par avis : celle déduite du nom tombait presque toujours sur la même. */
const REVIEW_COLORS = ['var(--color-clay-500)', 'var(--color-green-700)', 'var(--color-info-fg)', '#8a2440', 'var(--color-sand-800)']

/** Exemple chiffré, étiqueté comme tel : caution de 2 mois (valeur par défaut d'une annonce) sur un loyer de 75 000 F. */
const ESCROW_FLOW = [
  { when: 'Caution et avance', amount: '150 000 F', text: "Une fois le bail signé des deux côtés, le locataire paie la caution et l'avance : la caution est versée à Ekaaro, pas à vous.", locked: true },
  { when: 'Pendant le bail', amount: '150 000 F', text: "Ni vous ni le locataire n'y avez accès. Le montant est visible des deux côtés.", locked: true },
  { when: 'Fin du bail', amount: null, text: "Après l'état des lieux de sortie, vous avez 7 jours pour demander une retenue. Sinon, toute la caution est rendue au locataire. En cas de désaccord, l'équipe Ekaaro décide. Une question ?", locked: false }
]

/*
 * Compte déjà connecté (#9) : `/connexion` est réservée aux visiteurs (middleware guest-only) et
 * renvoyait un locataire dans son espace, sans moyen de publier.
 * - Il a déjà un rôle propriétaire (actif ou non) : un lien vers /pro, la garde des espaces y
 *   bascule d'elle-même et l'annonce.
 * - Il est seulement locataire : la fenêtre « Mettre un bien en location » (useBecomeLandlord)
 *   annonce les étapes, puis ajoute le rôle. Avant, un clic l'ajoutait sans rien expliquer.
 * Un visiteur garde le parcours d'inscription (`?role=bailleur`).
 */
const auth = useAuthApi()
const user = auth.user
const { roles, load: loadRoles } = useAccountRoles()
watch(() => user.value?.id, (id) => { if (id) void loadRoles() }, { immediate: true })
const { open: openBecomeLandlord } = useBecomeLandlord()

type CtaKind = 'signup' | 'space' | 'offer' | 'none'
const ctaKind = computed<CtaKind>(() => {
  const u = user.value
  if (!u) return 'signup'
  if (u.role === 'admin') return 'none'
  if (isOwnerRole(u.role) || (roles.value ?? []).some(isOwnerRole)) return 'space'
  return 'offer'
})
/** « Espace propriétaire » (« Espace agence » pour un compte agence créé par l'admin). */
const ownerSpace = computed(() => spaceName(ownerRoleOf(roles.value ?? [], user.value?.role) ?? 'landlord'))
const signupLink = { path: '/connexion', query: { role: 'bailleur' } }
</script>

<template>
  <!-- Page « Mettre en location » sur le modèle de la page « Organiser » de Veep. -->
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute -left-40 top-16 hidden h-[480px] w-[380px] rotate-[18deg] rounded-[200px] bg-green-50 md:block" aria-hidden="true" />
      <div class="pointer-events-none absolute -right-28 top-40 hidden h-[360px] w-[360px] rounded-full bg-clay-50 md:block" aria-hidden="true" />

      <div class="relative mx-auto max-w-[760px] px-[26px] pb-10 pt-10 text-center md:pb-14 md:pt-20">
        <span class="inline-block rounded-pill bg-clay-100 px-3.5 py-1.5 text-[14px] font-bold text-clay-700">Propriétaires, on vous attend !</span>
        <h1 v-reveal="{ y: 28, duration: .9 }" class="mb-0 mt-5 text-balance font-display text-[36px] font-extrabold leading-[1.04] tracking-[-.04em] text-[var(--text-primary)] md:text-[60px]">
          Louez votre bien, <span class="text-green-600">encaissez</span> en Mobile Money
        </h1>
        <p class="mx-auto mb-0 mt-5 max-w-[520px] text-pretty text-[16px] leading-[1.6] text-[var(--text-secondary)] md:text-[17.5px]">
          Annonces, visites, candidatures, bail et état des lieux signés en ligne : tout se gère depuis votre espace, et la caution reste chez Ekaaro.
        </p>

        <div class="mt-8 flex flex-col items-center">
          <div class="flex flex-wrap items-center justify-center gap-3">
            <NuxtLink v-if="ctaKind === 'signup'" :to="signupLink" class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]">
              Créer mon compte propriétaire<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
            </NuxtLink>
            <NuxtLink v-else-if="ctaKind === 'space'" to="/pro" class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]">
              Aller à mon {{ ownerSpace.toLowerCase() }}<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
            </NuxtLink>
            <button v-else-if="ctaKind === 'offer'" type="button" class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03]" @click="openBecomeLandlord">
              Mettre un bien en location<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
            </button>
            <NuxtLink :to="{ path: '/contact', query: { sujet: 'Publier un bien sur Ekaaro' } }" class="inline-flex items-center rounded-pill border border-[var(--border-default)] bg-white px-7 py-3.5 text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:border-green-600 hover:text-green-700">
              Nous contacter
            </NuxtLink>
          </div>
          <p v-if="ctaKind === 'signup'" class="mb-0 mt-4 text-[14.5px] text-[var(--text-muted)]">
            Déjà un compte propriétaire ? <NuxtLink :to="{ path: '/connexion', query: { redirect: '/pro' } }" class="font-bold text-green-700 hover:underline">Se connecter</NuxtLink>
          </p>
          <p v-if="ctaKind === 'offer'" class="mb-0 mt-4 max-w-[480px] text-[14px] leading-[1.5] text-[var(--text-muted)]">
            L'espace propriétaire s'ajoute à votre compte : votre espace locataire reste disponible.
          </p>
        </div>
      </div>

      <!-- Capture réelle de « Mes biens » (données d'exemple) dans un cadre pêche, bandeau sombre posé dessus -->
      <div class="relative mx-auto max-w-[1100px] px-[26px] pb-4">
        <div class="rounded-[32px] border border-dashed border-clay-300 bg-[linear-gradient(180deg,var(--color-clay-100),var(--color-clay-50))] px-4 pt-6 sm:px-10 sm:pt-10">
          <picture class="block overflow-hidden rounded-t-[22px] bg-white shadow-lift">
            <source media="(min-width: 640px)" srcset="/images/louer/louer-biens.jpg" width="2360" height="1320">
            <img src="/images/louer/louer-biens-mobile.jpg" alt="L’écran « Mes biens » de l’espace propriétaire : chaque bien avec ses logements occupés ou libres, son loyer et sa visibilité." class="block h-auto w-full" width="780" height="1240" loading="lazy">
          </picture>
        </div>
        <div class="relative z-10 mx-auto -mt-10 grid max-w-[940px] grid-cols-2 gap-y-5 rounded-[26px] bg-green-950 px-4 py-6 shadow-lift sm:-mt-12 md:grid-cols-4 md:divide-x md:divide-white/15 md:py-7">
          <div v-for="p in PROMISES" :key="p.value" class="px-3 text-center">
            <p class="m-0 font-display text-[22px] font-extrabold tracking-[-.03em] text-white md:text-[26px]">{{ p.value }}</p>
            <p class="mb-0 mt-1 text-[13px] leading-[1.4] text-white/70">{{ p.label }}</p>
          </div>
        </div>
      </div>
    </section>

    <section v-reveal class="mx-auto max-w-[1240px] px-[26px] pt-16 md:pt-24">
      <h2 class="m-0 text-center font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] md:text-[38px]">Comment ça marche <span class="text-green-600">pour vous ?</span></h2>
      <ol class="m-0 mt-10 grid list-none grid-cols-1 gap-8 p-0 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4 lg:gap-10">
        <li v-for="(s, i) in STEPS" :key="s.title" class="text-center sm:text-left">
          <span class="mx-auto grid h-16 w-16 place-items-center rounded-full sm:mx-0" :class="s.tone"><component :is="s.icon" class="h-7 w-7" :stroke-width="1.9" /></span>
          <p class="mb-0 mt-5 text-[12px] font-extrabold uppercase tracking-[.08em] text-[var(--text-faint)]">Étape {{ i + 1 }}</p>
          <h3 class="mb-0 mt-1 font-display text-[20px] font-bold tracking-[-.025em]">{{ s.title }}</h3>
          <p class="mb-0 mt-2 text-[15px] leading-[1.6] text-[var(--text-muted)]">{{ s.text }}</p>
        </li>
      </ol>
    </section>

    <section v-reveal class="mx-auto max-w-[1240px] px-[26px] pt-16 md:pt-24">
      <div class="rounded-[32px] bg-clay-50 p-6 sm:p-10">
        <p class="m-0 text-[13px] font-extrabold uppercase tracking-[.08em] text-clay-700">Séquestre</p>
        <h2 class="mb-0 mt-2 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] text-[var(--text-primary)] md:text-[34px]">Où va <span class="text-clay-500">la caution</span></h2>
        <p class="mb-7 mt-3 max-w-[640px] text-[15.5px] leading-[1.6] text-[var(--text-secondary)]">
          <span class="font-bold">Exemple</span> : loyer de <span class="font-mono">75 000 F</span>, caution de 2 mois. Sur Ekaaro, une annonce ne peut pas demander plus de 3 mois de caution.
        </p>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div v-for="e in ESCROW_FLOW" :key="e.when" class="rounded-card bg-white p-5.5 shadow-soft">
            <p class="m-0 text-[12px] font-extrabold uppercase tracking-[.07em] text-[var(--text-faint)]">{{ e.when }}</p>
            <p v-if="e.amount" class="mb-0 mt-2.5 inline-flex items-center gap-1.5 font-mono text-[22px] font-bold text-[var(--text-money-locked)]">
              <Lock class="h-4 w-4" :stroke-width="2" />{{ e.amount }}
            </p>
            <p v-else class="mb-0 mt-2.5 font-display text-[20px] font-bold text-[var(--text-secondary)]">Restitution</p>
            <p class="mb-0 mt-2 text-[14.5px] leading-[1.55] text-[var(--text-muted)]">
              {{ e.text }}
              <NuxtLink v-if="!e.locked" :to="{ path: '/contact', query: { sujet: 'Caution ou état des lieux' } }" class="font-bold text-green-700">Nous contacter</NuxtLink>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section v-reveal id="tarifs" class="mx-auto max-w-[1240px] scroll-mt-[94px] px-[26px] pt-6">
      <div class="flex flex-col gap-4 rounded-card bg-white p-6 shadow-soft sm:flex-row sm:items-center">
        <span class="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-tile-green text-tile-green-ink"><Banknote class="h-5 w-5" :stroke-width="2" /></span>
        <div class="flex-1">
          <h2 class="m-0 font-display text-[18px] font-bold tracking-[-.02em]">Tarifs</h2>
          <p class="mb-0 mt-1 text-[15px] leading-[1.55] text-[var(--text-muted)]">Les conditions tarifaires pour les propriétaires ne sont pas encore publiées sur le site. Écrivez-nous pour les connaître avant de publier.</p>
        </div>
        <NuxtLink :to="{ path: '/contact', query: { sujet: 'Publier un bien sur Ekaaro' } }" class="inline-flex flex-none items-center justify-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-5 py-2.5 text-[14px] font-bold text-sand-900 transition-colors hover:border-green-600 hover:text-green-700">
          Demander les tarifs<ArrowRight class="h-4 w-4" :stroke-width="2" />
        </NuxtLink>
      </div>
    </section>

    <!-- Avis de propriétaires : cartes qui défilent en continu (pause au survol, figées si l'utilisateur réduit les animations) -->
    <section v-reveal v-if="showSampleReviews" class="pt-16 md:pt-24" aria-labelledby="avis-titre">
      <h2 id="avis-titre" class="mx-auto mb-0 mt-0 max-w-[1240px] px-[26px] text-center font-display text-[28px] font-extrabold tracking-[-.035em] md:text-[38px]">Ils louent déjà <span class="text-green-600">avec Ekaaro</span></h2>
      <div class="mt-8 overflow-hidden motion-reduce:overflow-x-auto">
        <div class="flex w-max animate-[im-marquee_55s_linear_infinite] py-3 hover:[animation-play-state:paused] motion-reduce:animate-none motion-reduce:px-[26px]">
          <div
            v-for="(r, i) in [...SAMPLE_REVIEWS, ...SAMPLE_REVIEWS]"
            :key="i"
            class="flex-none pr-5"
            :class="i >= SAMPLE_REVIEWS.length ? 'motion-reduce:hidden' : ''"
            :aria-hidden="i >= SAMPLE_REVIEWS.length ? 'true' : undefined"
          >
            <figure class="m-0 flex h-full w-[300px] flex-col justify-between rounded-card bg-white p-6 shadow-soft sm:w-[340px]">
              <blockquote class="m-0 text-[16px] leading-[1.65] text-[var(--text-secondary)]">{{ r.quote }}</blockquote>
              <figcaption class="mt-6 flex items-center gap-3">
                <CoreAvatar :name="r.name" :size="36" :color="REVIEW_COLORS[i % SAMPLE_REVIEWS.length % REVIEW_COLORS.length]" />
                <span class="text-[15px] font-bold text-[var(--text-primary)]">{{ r.name }}, {{ r.place }}</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
      <div class="mt-7 flex items-center justify-center gap-4 px-[26px]">
        <div class="flex -space-x-2.5">
          <CoreAvatar v-for="(r, i) in SAMPLE_REVIEWS.slice(0, 4)" :key="r.name" :name="r.name" :size="40" :color="REVIEW_COLORS[i]" class="ring-2 ring-[var(--surface-page)]" />
        </div>
        <div>
          <p class="m-0 text-[16px] font-bold text-[var(--text-primary)]">{{ SAMPLE_REVIEW_STATS.landlords }} propriétaires actifs</p>
          <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">{{ SAMPLE_REVIEW_STATS.rating }} / 5 de satisfaction</p>
        </div>
      </div>
    </section>

    <section v-reveal v-if="ctaKind !== 'none'" class="mx-auto max-w-[1240px] px-[26px] pb-4 pt-16 md:pt-24">
      <div class="relative flex flex-col items-start gap-6 overflow-hidden rounded-[32px] bg-green-950 p-8 sm:flex-row sm:items-center sm:justify-between sm:p-12">
        <div class="pointer-events-none absolute -right-20 -top-24 h-[300px] w-[300px] rounded-full border-[50px] border-white/[.04]" aria-hidden="true" />
        <div class="relative">
          <h3 class="m-0 font-display text-[26px] font-extrabold tracking-[-.03em] text-white md:text-[32px]">Prêt à publier votre premier bien ?</h3>
          <p class="mb-0 mt-2 text-[16px] text-white/75">
            {{ ctaKind === 'signup' ? 'Créez votre compte, faites-le vérifier, puis publiez.' : ctaKind === 'space' ? `Vos biens et vos annonces se gèrent depuis votre ${ownerSpace.toLowerCase()}.` : 'Ajoutez l\'espace propriétaire à votre compte : votre espace locataire reste disponible.' }}
          </p>
        </div>
        <NuxtLink v-if="ctaKind === 'signup'" :to="signupLink" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03]">Commencer</NuxtLink>
        <NuxtLink v-else-if="ctaKind === 'space'" to="/pro" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03]">{{ ownerSpace }}</NuxtLink>
        <button v-else type="button" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03]" @click="openBecomeLandlord">
          Mettre un bien en location
        </button>
      </div>
    </section>
  </div>
</template>
