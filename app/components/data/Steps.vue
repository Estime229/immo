<script setup lang="ts">
/** Avancement en quelques points reliés : tient sur un téléphone, les libellés passent à la ligne. `current` compte à partir de 1. */
defineProps<{ steps: readonly string[]; current: number }>()
</script>

<template>
  <ol class="m-0 flex list-none items-start p-0" aria-label="Avancement">
    <li v-for="(label, i) in steps" :key="label" class="flex items-start" :class="i < steps.length - 1 ? 'flex-1' : ''" :aria-current="current === i + 1 ? 'step' : undefined">
      <span class="flex flex-col items-start gap-1.5">
        <span class="h-[11px] w-[11px] rounded-pill" :class="current >= i + 1 ? 'bg-green-600' : 'bg-[var(--border-default)]'" />
        <span class="text-[13px] font-semibold leading-tight" :class="current === i + 1 ? 'text-green-700' : 'text-[var(--text-muted)]'">{{ label }}</span>
      </span>
      <span v-if="i < steps.length - 1" class="mx-1.5 mt-[5px] h-0.5 flex-1" :class="current > i + 1 ? 'bg-green-600' : 'bg-[var(--border-subtle)]'" />
    </li>
  </ol>
</template>
