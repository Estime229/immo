<script setup lang="ts">
import { Check, Plus } from '@lucide/vue'
import type { Component } from 'vue'

/** Partie facultative d'un formulaire : une tuile qui ouvre une fenêtre, puis montre ce qui est rempli. */
defineProps<{ icon: Component; title: string; emptyText: string; summary?: string }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    aria-haspopup="dialog"
    class="group flex w-full flex-col items-start rounded-2xl border-[1.5px] p-4 text-left transition-colors duration-[var(--duration-base)]"
    :class="summary ? 'border-green-600 bg-green-50' : 'border-dashed border-[var(--border-default)] bg-white hover:border-green-600'"
    @click="$emit('click')"
  >
    <span class="flex w-full items-center justify-between">
      <span class="grid h-11 w-11 place-items-center rounded-full" :class="summary ? 'bg-green-700 text-white' : 'bg-clay-50 text-clay-500'">
        <component :is="icon" class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" />
      </span>
      <component :is="summary ? Check : Plus" class="h-5 w-5" :class="summary ? 'text-green-700' : 'text-[var(--text-faint)] group-hover:text-green-700'" :stroke-width="2.2" aria-hidden="true" />
    </span>
    <span class="mt-3 block font-display text-[17px] font-bold text-[var(--text-primary)]">{{ title }}</span>
    <span class="mt-0.5 block text-[14px] leading-[1.45] text-[var(--text-muted)]">{{ summary || emptyText }}</span>
  </button>
</template>
