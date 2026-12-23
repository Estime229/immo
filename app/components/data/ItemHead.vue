<script setup lang="ts">
/**
 * Haut de la page d'un élément : qui ou quoi, où, où ça en est (`text`, `hint`), puis les actions.
 * Slots : `lead` (avatar, date, icône), `badges`, défaut (messages), `actions`.
 */
defineProps<{ title: string; subtitle?: string; subtitleTo?: string | null; text?: string; hint?: string; error?: string }>()
</script>

<template>
  <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
    <div class="flex items-start gap-3.5">
      <div v-if="$slots.lead" class="flex-none"><slot name="lead" /></div>
      <div class="min-w-0 flex-1">
        <h2 class="m-0 font-display text-[21px] font-bold leading-tight tracking-[-.02em] [overflow-wrap:anywhere] sm:text-[24px]">{{ title }}</h2>
        <p v-if="subtitle" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">
          <NuxtLink v-if="subtitleTo" :to="subtitleTo" class="text-inherit underline decoration-[var(--border-default)] underline-offset-2 hover:text-green-700">{{ subtitle }}</NuxtLink>
          <template v-else>{{ subtitle }}</template>
        </p>
        <p v-if="$slots.badges" class="mb-0 mt-2.5 flex flex-wrap gap-2"><slot name="badges" /></p>
      </div>
    </div>
    <p v-if="text" class="mb-0 mt-5 text-[16px] font-bold first-letter:uppercase">{{ text }}</p>
    <p v-if="hint" class="mb-0 text-[15px] leading-[1.55] text-[var(--text-muted)]" :class="text ? 'mt-1' : 'mt-5'">{{ hint }}</p>
    <slot />
    <div v-if="$slots.actions" class="mt-4.5 flex flex-wrap items-center gap-2 border-t border-sand-200 pt-4.5"><slot name="actions" /></div>
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
  </section>
</template>
