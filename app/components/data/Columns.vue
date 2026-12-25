<script setup lang="ts">
/**
 * Page de détail en pleine largeur : l'essentiel à gauche, le complément (`side`) à droite sur grand
 * écran, l'un sous l'autre sinon. Sans complément (sections masquées), l'essentiel prend toute la place.
 */
</script>

<template>
  <div class="flex flex-col gap-4.5 xl:not-has-[>aside:empty]:grid xl:not-has-[>aside:empty]:items-start xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
    <div class="flex min-w-0 flex-col gap-4.5"><slot /></div>
    <aside class="flex min-w-0 flex-col gap-4.5 empty:hidden"><slot name="side" /></aside>
  </div>
</template>
