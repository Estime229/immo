<script setup lang="ts">
import { frDate } from '~/utils/dates'

/** Jour et mois dans un carré, en tête d'une ligne datée (séjour, visite). `muted` : c'est passé ou annulé. */
const props = defineProps<{ date: string; muted?: boolean }>()
const at = computed(() => new Date(`${props.date.slice(0, 10)}T12:00:00`))
</script>

<template>
  <span class="flex h-[52px] w-[52px] flex-col items-center justify-center rounded-md" :class="muted ? 'bg-sand-200 text-[var(--text-secondary)]' : 'bg-green-50 text-green-800'">
    <span class="text-[19px] font-extrabold leading-none">{{ at.getDate() }}</span>
    <span class="mt-1 text-[12px] font-bold leading-none">{{ frDate(at, { month: 'short' }) }}</span>
  </span>
</template>
