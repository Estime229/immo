<script setup lang="ts">
/** Quelques faits en « libellé : valeur », sur deux colonnes, trois si la place le permet. */
defineProps<{ items: { label: string; value: string }[] }>()
</script>

<template>
  <div class="@container">
    <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-3.5 @md:grid-cols-3">
      <div v-for="i in items" :key="i.label" class="min-w-0">
        <dt class="text-[14px] text-[var(--text-muted)]">{{ i.label }}</dt>
        <dd class="m-0 mt-0.5 text-[15px] font-bold first-letter:uppercase [overflow-wrap:anywhere]">{{ i.value }}</dd>
      </div>
    </dl>
  </div>
</template>
