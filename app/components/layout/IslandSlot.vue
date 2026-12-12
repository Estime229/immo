<script setup lang="ts">
/**
 * Élément repliable de l'île de navigation : il s'ouvre et se referme en largeur (colonne de grille
 * de 0fr à 1fr), si bien que l'île, dont la largeur suit son contenu, s'élargit et se resserre en
 * douceur. Replié, il sort du parcours clavier et des lecteurs d'écran (`inert`).
 */
defineProps<{ show: boolean }>()
</script>

<template>
  <div
    class="grid flex-none transition-[grid-template-columns,opacity] duration-[.42s] ease-[var(--ease-standard)] motion-reduce:transition-none"
    :class="show ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'"
    :inert="!show || undefined"
  >
    <div class="flex min-w-0 items-center overflow-x-clip whitespace-nowrap">
      <slot />
    </div>
  </div>
</template>
