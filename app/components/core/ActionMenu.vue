<script setup lang="ts">
import { Ellipsis } from '@lucide/vue'
import type { Component } from 'vue'

/**
 * Menu « … » d'une ligne ou d'une fiche : les actions secondaires, pour ne laisser qu'un bouton
 * visible. Une entrée avec `to` est un lien ; les autres émettent `select`. Les entrées `danger`
 * se placent en dernier, sous un filet.
 */
export interface ActionMenuItem {
  key: string
  label: string
  icon?: Component
  to?: string | Record<string, unknown>
  /** Ouvre le lien dans un nouvel onglet. */
  external?: boolean
  locked?: boolean
  danger?: boolean
}
const props = defineProps<{ items: ActionMenuItem[]; label: string }>()
const emit = defineEmits<{ select: [key: string] }>()

const NuxtLink = resolveComponent('NuxtLink')
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
/** Ouvre vers le haut quand la place manque dessous (barre d'onglets du bas comprise, sur téléphone). */
const up = ref(false)
const BOTTOM_BAR = 100
async function place() {
  up.value = false
  await nextTick()
  const button = trigger.value?.getBoundingClientRect()
  const height = menu.value?.offsetHeight ?? 0
  if (!button) return
  up.value = window.innerHeight - button.bottom - height < BOTTOM_BAR && button.top - height > 80
}

function onDocClick(e: MouseEvent) {
  if (!root.value?.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  open.value = false
  trigger.value?.focus()
}
function release() {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
}
watch(open, (v) => {
  release()
  if (!v) return
  void place()
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(release)

function pick(item: ActionMenuItem) {
  open.value = false
  if (!item.to) emit('select', item.key)
}
const firstDanger = computed(() => props.items.findIndex(i => i.danger))
</script>

<template>
  <div ref="root" class="relative flex-none">
    <button ref="trigger" type="button" class="grid h-11 w-11 cursor-pointer place-items-center rounded-pill text-[var(--text-secondary)] hover:bg-sand-100" :class="open ? 'bg-sand-100' : ''" :aria-label="label" :aria-expanded="open" @click="open = !open">
      <Ellipsis class="h-5 w-5" :stroke-width="2" aria-hidden="true" />
    </button>
    <div v-if="open" ref="menu" class="absolute right-0 z-30 w-60 animate-[im-rise_.18s_ease_both] rounded-xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-panel" :class="up ? 'bottom-full mb-1' : 'top-full mt-1'">
      <template v-for="(i, n) in items" :key="i.key">
        <div v-if="n > 0 && n === firstDanger" class="my-1.5 h-px bg-sand-200" />
        <component
          :is="i.to ? NuxtLink : 'button'"
          v-bind="i.to ? { to: i.to, target: i.external ? '_blank' : undefined } : { type: 'button' }"
          class="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-[15px] font-semibold no-underline hover:bg-sand-100"
          :class="i.danger ? 'text-danger-fg' : 'text-[var(--text-primary)]'"
          @click="pick(i)"
        >
          <component :is="i.icon" v-if="i.icon" class="h-4 w-4 flex-none" :class="i.danger ? '' : 'text-[var(--text-faint)]'" :stroke-width="1.9" aria-hidden="true" />
          <span class="flex-1">{{ i.label }}</span>
          <CoreLockIcon v-if="i.locked" :size="12" class="text-[var(--text-faint)]" />
        </component>
      </template>
    </div>
  </div>
</template>
