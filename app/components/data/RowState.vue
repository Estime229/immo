<script setup lang="ts">
/** À droite d'une ligne : ce qui se passe, en couleur, et un détail dessous. */
defineProps<{ text: string; tone?: 'ok' | 'warn' | 'danger' | 'neutral'; detail?: string }>()
const TONE = { ok: 'text-ok-fg', warn: 'text-warn-fg', danger: 'text-danger-fg', neutral: 'text-[var(--text-muted)]' } as const
</script>

<template>
  <div>
    <p class="m-0 text-[15px] font-semibold" :class="TONE[tone ?? 'neutral']">{{ text }}</p>
    <p v-if="detail" class="mb-0 mt-0.5 first-letter:uppercase text-[14px] text-[var(--text-muted)]">{{ detail }}</p>
  </div>
</template>
