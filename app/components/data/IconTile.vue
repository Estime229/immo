<script setup lang="ts">
import type { Component } from 'vue'

/** Pictogramme dans un carré, en tête d'une ligne ou d'une page (demande, candidature). `muted` : c'est terminé. */
defineProps<{ icon: Component; muted?: boolean }>()
</script>

<template>
  <span class="grid h-[46px] w-[46px] place-items-center rounded-md" :class="muted ? 'bg-sand-200 text-[var(--text-secondary)]' : 'bg-green-50 text-green-700'">
    <component :is="icon" class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" />
  </span>
</template>
