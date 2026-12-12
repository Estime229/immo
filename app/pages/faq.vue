<script setup lang="ts">
import { ArrowRight, ChevronDown, MessageCircle, Search, SearchX } from '@lucide/vue'
import { FAQ } from '~/utils/faq'
import { helpWhatsappHref } from '~/utils/contact'

const whatsappHref = helpWhatsappHref('question')

/* Questions et réponses : utils/faq.ts (deux phrases au plus par réponse, vérifié par les tests). */
const CATEGORIES = Object.keys(FAQ)
const CATEGORY_OPTIONS = CATEGORIES.map(c => ({ value: c, label: c }))

/* Catégorie et recherche dans l'URL (`?cat=`, `?q=`) : un lien partagé ou le retour arrière gardent la vue. */
const route = useRoute()
const router = useRouter()
function fromQuery() {
  const c = String(route.query.cat ?? '')
  return { category: CATEGORIES.includes(c) ? c : CATEGORIES[0]!, q: String(route.query.q ?? '') }
}
const category = ref(fromQuery().category)
const query = ref(fromQuery().q)
const openQuestion = ref<string | null>(null)

watch(() => [route.query.cat, route.query.q], () => {
  const next = fromQuery()
  category.value = next.category
  if (next.q !== query.value) query.value = next.q
})
watch(category, c => {
  openQuestion.value = null
  router.replace({ query: { ...route.query, cat: c === CATEGORIES[0] ? undefined : c } })
})
let qTimer: ReturnType<typeof setTimeout> | undefined
watch(query, q => {
  clearTimeout(qTimer)
  qTimer = setTimeout(() => router.replace({ query: { ...route.query, q: q.trim() || undefined } }), 300)
})

/** Une recherche porte sur toutes les catégories : la bonne réponse peut être rangée ailleurs. */
const searching = computed(() => !!query.value.trim())
const items = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return FAQ[category.value]!.map(item => ({ ...item, category: category.value }))
  return CATEGORIES.flatMap(c => FAQ[c]!.map(item => ({ ...item, category: c })))
    .filter(item => `${item.question} ${item.answer}`.toLowerCase().includes(q))
})

function toggle(question: string) {
  openQuestion.value = openQuestion.value === question ? null : question
}
</script>

<template>
  <div class="mx-auto max-w-[900px] animate-[im-fade_.3s_ease_backwards] px-[26px] pb-[70px] pt-[26px]">
    <h1 class="m-0 font-display text-[32px] font-extrabold leading-[1.08] tracking-[-.04em] sm:text-[40px]">Questions fréquentes</h1>
    <p class="mb-0 mt-2 text-[15px] text-[var(--text-muted)]">Louer, publier, payer, se faire vérifier : ce que l'application fait aujourd'hui.</p>

    <label class="relative mt-5.5 block">
      <Search class="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" :stroke-width="1.9" />
      <input
        v-model="query"
        type="search"
        placeholder="Rechercher une question…"
        aria-label="Rechercher une question"
        class="h-12 w-full rounded-pill border border-[var(--border-default)] bg-white pl-10 pr-4 text-[16px] font-semibold outline-none focus:border-green-600"
      >
    </label>

    <div v-if="!searching" class="-mx-[26px] mt-4 overflow-x-auto px-[26px] [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <FormsSegmentedControl v-model="category" :options="CATEGORY_OPTIONS" size="sm" />
    </div>
    <p v-else class="mb-0 mt-4 text-[13px] text-[var(--text-faint)]">
      {{ items.length }} résultat{{ items.length > 1 ? 's' : '' }} dans toutes les catégories
    </p>

    <div v-if="items.length" class="mt-5.5 rounded-card bg-white shadow-soft px-5.5 py-1">
      <div v-for="item in items" :key="item.question" class="border-b border-sand-200 last:border-b-0">
        <button
          type="button"
          class="flex w-full items-center gap-3.5 py-4 text-left"
          :aria-expanded="openQuestion === item.question"
          @click="toggle(item.question)"
        >
          <span class="min-w-0 flex-1">
            <span v-if="searching" class="mb-1 block text-[13px] text-[var(--text-faint)]">{{ item.category }}</span>
            <span class="block text-[16px] font-bold tracking-[-.01em]">{{ item.question }}</span>
          </span>
          <ChevronDown
            class="h-[18px] w-[18px] flex-none text-[var(--text-faint)] transition-transform duration-[var(--duration-base)]"
            :class="openQuestion === item.question ? 'rotate-180' : 'rotate-0'"
            :stroke-width="1.9"
          />
        </button>
        <p v-if="openQuestion === item.question" class="mb-0 max-w-[680px] pb-4.5 text-[15px] leading-[1.65] text-[var(--text-secondary)]">{{ item.answer }}</p>
      </div>
    </div>
    <div v-else class="mt-5.5 rounded-2xl border border-dashed border-[var(--border-default)] bg-white px-5 py-10 text-center">
      <span class="mx-auto grid h-[46px] w-[46px] place-items-center rounded-pill bg-green-50 text-green-700"><SearchX class="h-5 w-5" :stroke-width="1.9" /></span>
      <p class="mb-0 mt-3 text-[16px] font-bold">Aucune question ne correspond à «&nbsp;{{ query.trim() }}&nbsp;»</p>
      <p class="mb-0 mt-1.5 text-[15px] text-[var(--text-muted)]">Essayez un autre mot, ou posez-nous directement la question.</p>
      <button type="button" class="mt-3.5 text-[14px] font-bold text-green-700" @click="query = ''">Effacer la recherche</button>
    </div>

    <div class="mt-5.5 rounded-2xl border border-green-200 bg-green-50 p-5.5">
      <p class="m-0 text-[16px] font-bold text-green-900">Votre question n'est pas là ?</p>
      <p class="mb-0 mt-1 text-[15px] text-green-800">Écrivez-nous sur WhatsApp : le message est déjà prêt, il suffit de l'envoyer.</p>
      <div class="mt-4 flex flex-wrap gap-2.5">
        <a :href="whatsappHref" target="_blank" rel="noopener" class="inline-flex min-h-12 items-center gap-2 rounded-pill bg-[image:var(--action-primary)] px-5 text-[15px] font-bold text-white shadow-action">
          <MessageCircle class="h-5 w-5" :stroke-width="2.2" aria-hidden="true" />Écrire sur WhatsApp
        </a>
        <NuxtLink to="/contact" class="inline-flex min-h-12 items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-5 text-[15px] font-bold text-[var(--text-secondary)]">
          Formulaire de contact<ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
