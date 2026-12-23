<script setup lang="ts">
/** Confirmation simple dans une fenêtre : ce qui va se passer, puis confirmer ou garder. Le slot reçoit un complément. Dans le titre, une espace insécable garde le « ? » avec le dernier mot. */
withDefaults(defineProps<{ title: string; text: string; confirm: string; keep?: string; busy: boolean; error?: string; /** Rouge par défaut ; `primary` si rien n'est perdu. */ tone?: 'danger' | 'primary' }>(), { keep: 'Garder', error: '', tone: 'danger' })
defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <CoreModal open :title="title.replace(/ ([?!:;])/g, '\u00a0$1')" width="480px" @close="$emit('close')">
    <p class="m-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">{{ text }}</p>
    <slot />
    <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton tone="secondary" :disabled="busy" @click="$emit('close')">{{ keep }}</CoreButton>
        <CoreButton :tone="tone" :disabled="busy" @click="$emit('confirm')">{{ busy ? 'Un instant…' : confirm }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
