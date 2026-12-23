<script setup lang="ts">
/** Bloc du profil : un titre et des lignes `AccountSettingRow`. `name` sert d'ancre (`#section-securite`). */
defineProps<{ name: string; title: string; hint?: string }>()
</script>

<template>
  <section :id="`section-${name}`" class="scroll-mt-[90px] rounded-card bg-white px-5 pb-1 pt-5 shadow-soft sm:px-6">
    <h2 class="m-0 font-display text-[19px] font-bold tracking-[-.02em]">{{ title }}</h2>
    <p v-if="hint" class="mb-1 mt-1 text-[15px] text-[var(--text-muted)]">{{ hint }}</p>
    <slot />
  </section>
</template>
