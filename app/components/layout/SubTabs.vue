<script setup lang="ts">
/**
 * Rubriques d'une page (tous écrans), communes aux trois espaces : onglets soulignés, et non en
 * pastilles, qui restent réservées aux filtres à l'intérieur des pages. L'onglet ouvert est toujours
 * ramené dans l'écran : sur téléphone, le dernier de la rangée restait coupé.
 */
export interface SubTab { key: string; label: string; to: string; active: boolean; badge?: string; locked?: boolean }
const props = defineProps<{ items: SubTab[]; label: string }>()

const nav = ref<HTMLElement | null>(null)
function reveal() {
  const el = nav.value
  const current = el?.querySelector<HTMLElement>('[aria-current="page"]')
  if (el && current) el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2
}
onMounted(reveal)
watch(() => props.items.map(i => `${i.key}${i.active}${i.badge ?? ''}`).join(), () => nextTick(reveal))
</script>

<template>
  <nav ref="nav" class="relative flex items-center gap-5 overflow-x-auto border-b border-[var(--border-subtle)] px-4 [scrollbar-width:none] sm:gap-6 sm:px-8 lg:px-0 lg:pt-2" :aria-label="label">
    <NuxtLink
      v-for="t in items"
      :key="t.key"
      :to="t.to"
      class="-mb-px flex flex-none items-center gap-1.5 whitespace-nowrap border-b-[2.5px] pb-3 pt-3.5 text-[15px] font-bold transition-colors"
      :class="t.active ? 'border-green-700 text-green-900' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'"
      :aria-current="t.active ? 'page' : undefined"
    >
      {{ t.label }}
      <CoreLockIcon v-if="t.locked" :size="11" />
      <span v-if="t.badge" class="rounded-pill bg-clay-500 px-1.5 py-px text-[12px] font-black text-white">{{ t.badge }}</span>
    </NuxtLink>
  </nav>
</template>
