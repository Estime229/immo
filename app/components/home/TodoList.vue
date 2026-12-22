<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import type { HomeTodo } from '~/utils/homeTodos'

/**
 * « À faire », en tête des trois accueils : trois lignes au plus, la première avec le seul bouton
 * plein de l'écran. Le reste se déplie. `quiet` : une source n'a pas répondu, on ne peut donc pas
 * affirmer que tout est à jour.
 */
const MAX = 3
const props = defineProps<{ items: HomeTodo[]; quiet?: boolean }>()

const expanded = ref(false)
const hiddenCount = computed(() => Math.max(0, props.items.length - MAX))
const shown = computed(() => (expanded.value ? props.items : props.items.slice(0, MAX)))
</script>

<template>
  <section v-if="items.length" class="mb-7" aria-labelledby="home-todo">
    <h2 id="home-todo" class="mb-3 mt-0 text-[18px] font-bold">À faire</h2>
    <div class="rounded-card bg-white px-5 shadow-soft">
      <ul class="m-0 list-none divide-y divide-sand-200 p-0">
        <li v-for="(t, i) in shown" :key="t.key" class="flex items-center gap-3 py-4">
          <div class="min-w-0 flex-1">
            <p class="m-0 text-[15px] font-bold leading-snug [overflow-wrap:anywhere]" :class="t.late ? 'text-danger-fg' : ''">{{ t.label }}</p>
            <p v-if="t.hint" class="mb-0 mt-0.5 line-clamp-2 text-[14px] text-[var(--text-muted)]">{{ t.hint }}</p>
          </div>
          <NuxtLink
            :to="t.to"
            :aria-label="`${t.cta} : ${t.label}`"
            class="inline-flex min-h-11 flex-none items-center rounded-pill px-5 text-[15px] font-bold"
            :class="i === 0 ? 'bg-[image:var(--action-primary)] text-white shadow-action' : 'border border-[var(--border-default)] bg-white text-sand-900 hover:border-green-600'"
          >{{ t.cta }}</NuxtLink>
        </li>
      </ul>
      <button v-if="hiddenCount" type="button" class="flex min-h-12 w-full items-center gap-1.5 border-t border-sand-200 text-left text-[15px] font-bold text-green-700" :aria-expanded="expanded" @click="expanded = !expanded">
        {{ expanded ? 'Voir moins' : hiddenCount > 1 ? `Voir les ${hiddenCount} autres` : 'Voir 1 autre' }}
        <ChevronDown class="h-4 w-4 transition-transform" :class="expanded ? 'rotate-180' : ''" :stroke-width="2" aria-hidden="true" />
      </button>
    </div>
  </section>
  <p v-else-if="!quiet" class="mb-7 mt-0 flex items-center gap-2 text-[16px] font-semibold text-green-800">
    <Check class="h-5 w-5 flex-none" :stroke-width="2.2" aria-hidden="true" />Rien à faire, tout est à jour.
  </p>
</template>
