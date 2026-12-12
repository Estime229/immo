<script setup lang="ts">
import { ArrowRight, Banknote, BadgeCheck, ClipboardCheck, House, LayoutGrid, Lock, MessageSquare, Plus, UserRound, Wallet } from '@lucide/vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Page « Louer votre bien ». Ne dit que ce que l'application fait : pas de chiffres ni de
 * témoignages inventés, pas de taux de commission (l'API n'en publie aucun — GET /settings/public
 * ne contient que la TVA et les frais de recouvrement), pas de délai de restitution de caution
 * (restitution pas encore gérée, voir locataire/wallet.vue).
 */
const STEPS = [
  { tone: 'bg-tile-clay text-tile-clay-ink', icon: BadgeCheck, title: 'Vous faites vérifier votre compte', text: "Pièce d'identité et justificatifs (titre de propriété recommandé). L'équipe Ekaaro les examine : la publication s'ouvre une fois le compte validé." },
  { tone: 'bg-tile-green text-tile-green-ink', icon: House, title: 'Vous publiez', text: 'Photos, loyer, caution et conditions de chaque logement, proposé en location au mois ou en séjour à la nuit. Votre vitrine publique regroupe vos annonces.' },
  { tone: 'bg-tile-sky text-tile-sky-ink', icon: UserRound, title: 'Vous choisissez', text: "Demandes de visite et candidatures viennent de locataires dont l'identité a été vérifiée. Vous acceptez, proposez un autre horaire ou refusez." },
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

/** Maquette de l'espace pro (purement décorative, lignes vides : aucune donnée inventée). */
const MOCK_NAV = [
  { icon: LayoutGrid, label: 'Aperçu', active: false },
  { icon: House, label: 'Mes biens', active: true },
  { icon: UserRound, label: 'Locataires', active: false },
  { icon: Wallet, label: 'Portefeuille', active: false },
  { icon: MessageSquare, label: 'Messages', active: false }
]
const MOCK_PILLS = ['bg-tile-green', 'bg-tile-sun', 'bg-tile-sky']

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
  { when: 'Fin du bail', amount: null, text: "La restitution n'est pas encore gérée dans l'application. Pour une fin de bail, écrivez-nous.", locked: false }
]

/*
 * Compte déjà connecté (#9) : `/connexion` est réservée aux visiteurs (middleware guest-only) et
 * renvoyait un locataire dans son espace, sans moyen de publier. On lui propose d'ajouter le rôle
 * propriétaire (POST /user/roles, idempotent) puis d'y basculer (POST /auth/switch-role).
 */
const auth = useAuthApi()
const user = auth.user
const PRO_ROLES = ['landlord', 'agent', 'agency']
type CtaKind = 'signup' | 'space' | 'switch' | 'none'
const ctaKind = computed<CtaKind>(() => {
  const u = user.value
  if (!u) return 'signup'
  if (PRO_ROLES.includes(u.role)) return 'space'
  if (u.role === 'admin') return 'none'
  return 'switch'
})
const signupLink = { path: '/connexion', query: { role: 'bailleur' } }

const switching = ref(false)
const switchError = ref('')
async function becomeLandlord() {
  if (switching.value) return
  switching.value = true
  switchError.value = ''
  try {
    await auth.addRole('landlord')
    await auth.switchRole('landlord')
    await navigateTo('/pro')
  } catch (e) {
    switchError.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'espace propriétaire n'a pas pu être ouvert. Réessayez.") : "L'espace propriétaire n'a pas pu être ouvert. Réessayez."
  } finally {
    switching.value = false
  }
}
</script>

<template>
  <!-- Page « Louer votre bien » sur le modèle de la page « Organiser » de Veep. -->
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
              Aller à mon espace propriétaire<ArrowRight class="h-[18px] w-[18px]" :stroke-width="2.2" />
            </NuxtLink>
            <button v-else-if="ctaKind === 'switch'" type="button" class="inline-flex items-center gap-2 rounded-pill bg-green-700 px-7 py-3.5 text-[16px] font-bold text-white shadow-cta transition-transform hover:scale-[1.03] disabled:opacity-60" :disabled="switching" @click="becomeLandlord">
              {{ switching ? 'Ouverture de l\'espace…' : 'Passer en espace propriétaire' }}<ArrowRight v-if="!switching" class="h-[18px] w-[18px]" :stroke-width="2.2" />
            </button>
            <NuxtLink :to="{ path: '/contact', query: { sujet: 'Publier un bien sur Ekaaro' } }" class="inline-flex items-center rounded-pill border border-[var(--border-default)] bg-white px-7 py-3.5 text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:border-green-600 hover:text-green-700">
              Nous contacter
            </NuxtLink>
          </div>
          <p v-if="ctaKind === 'signup'" class="mb-0 mt-4 text-[14.5px] text-[var(--text-muted)]">
            Déjà un compte propriétaire ? <NuxtLink :to="{ path: '/connexion', query: { redirect: '/pro' } }" class="font-bold text-green-700 hover:underline">Se connecter</NuxtLink>
          </p>
          <template v-if="ctaKind === 'switch'">
            <p class="mb-0 mt-4 max-w-[480px] text-[14px] leading-[1.5] text-[var(--text-muted)]">
              Le rôle propriétaire s'ajoute à votre compte : votre espace actuel reste disponible, vous passez de l'un à l'autre depuis le menu.
            </p>
            <p v-if="switchError" class="mb-0 mt-3 inline-block rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg">{{ switchError }}</p>
          </template>
        </div>
      </div>

      <!-- Maquette de l'espace pro dans un cadre pêche, bandeau sombre posé dessus (comme Veep) -->
      <div class="relative mx-auto max-w-[1100px] px-[26px] pb-4">
        <div class="rounded-[32px] border border-dashed border-clay-300 bg-[linear-gradient(180deg,var(--color-clay-100),var(--color-clay-50))] px-4 pt-6 sm:px-10 sm:pt-10" aria-hidden="true">
          <div class="flex overflow-hidden rounded-t-[22px] bg-white shadow-lift">
            <div class="hidden w-[200px] flex-none bg-sand-100 p-4 sm:block">
              <div class="flex items-center gap-2">
                <img src="/images/logo.png" alt="" class="h-6 w-6 rounded-[7px]" width="24" height="24">
                <span class="font-display text-[16px] font-extrabold tracking-[-.03em] text-green-900">ekaaro</span>
              </div>
              <div class="mt-5 space-y-1">
                <div v-for="n in MOCK_NAV" :key="n.label" class="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] font-bold" :class="n.active ? 'bg-tile-green text-green-800' : 'text-[var(--text-muted)]'">
                  <component :is="n.icon" class="h-3.5 w-3.5" :stroke-width="2" />{{ n.label }}
                </div>
              </div>
            </div>
            <div class="min-w-0 flex-1 p-4 sm:p-6">
              <div class="flex items-center justify-between gap-3">
                <span class="font-display text-[18px] font-bold tracking-[-.02em] text-[var(--text-primary)]">Mes biens</span>
                <span class="flex items-center gap-1 rounded-pill bg-green-700 px-3 py-1.5 text-[11.5px] font-bold text-white"><Plus class="h-3 w-3" :stroke-width="2.8" />Ajouter un bien</span>
              </div>
              <div class="mt-4 flex gap-2">
                <div class="h-7 w-24 rounded-pill border border-[var(--border-subtle)]" />
                <div class="h-7 w-24 rounded-pill border border-[var(--border-subtle)]" />
                <div class="h-7 flex-1 rounded-pill border border-[var(--border-subtle)]" />
              </div>
              <div class="mt-4 grid grid-cols-[2fr_1fr_1fr] gap-3 rounded-lg bg-sand-50 px-3 py-2 text-[10px] font-extrabold uppercase tracking-[.06em] text-[var(--text-faint)] sm:grid-cols-[2fr_1fr_1fr_1fr]">
                <span>Logement</span><span>Loyer</span><span class="hidden sm:block">Locataire</span><span>Statut</span>
              </div>
              <div v-for="(pill, i) in MOCK_PILLS" :key="i" class="grid grid-cols-[2fr_1fr_1fr] items-center gap-3 border-b border-sand-100 px-3 py-3 last:border-b-0 sm:grid-cols-[2fr_1fr_1fr_1fr]">
                <div class="flex items-center gap-2.5"><div class="h-8 w-8 flex-none rounded-lg bg-sand-200" /><div class="h-2.5 w-full max-w-[120px] rounded-pill bg-sand-200" /></div>
                <div class="h-2.5 w-14 rounded-pill bg-clay-100" />
                <div class="hidden h-2.5 w-16 rounded-pill bg-sand-200 sm:block" />
                <div class="h-5 w-16 rounded-pill" :class="pill" />
              </div>
            </div>
          </div>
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
            {{ ctaKind === 'signup' ? 'Créez votre compte, faites-le vérifier, puis publiez.' : ctaKind === 'space' ? 'Vos biens et vos annonces se gèrent depuis votre espace propriétaire.' : 'Ajoutez l\'espace propriétaire à votre compte en un clic.' }}
          </p>
        </div>
        <NuxtLink v-if="ctaKind === 'signup'" :to="signupLink" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03]">Commencer</NuxtLink>
        <NuxtLink v-else-if="ctaKind === 'space'" to="/pro" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03]">Mon espace propriétaire</NuxtLink>
        <button v-else type="button" class="relative whitespace-nowrap rounded-pill bg-white px-7 py-3.5 text-[16px] font-bold text-green-900 transition-transform hover:scale-[1.03] disabled:opacity-60" :disabled="switching" @click="becomeLandlord">
          {{ switching ? 'Ouverture…' : 'Passer en espace propriétaire' }}
        </button>
      </div>
    </section>
  </div>
</template>
