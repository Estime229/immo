<script setup lang="ts">
/** Biens confiés à un membre : il n'agit que sur ceux qui sont cochés. */
defineProps<{ properties: { id: string; name: string }[] }>()
const model = defineModel<string[]>({ required: true })
</script>

<template>
  <div>
    <p class="mb-1 mt-0 text-[14px] font-bold">Biens confiés</p>
    <p v-if="!properties.length" class="m-0 text-[14px] text-[var(--text-muted)]">
      Vous n'avez pas encore de bien : un membre n'agit que sur les biens que vous lui confiez.
      <NuxtLink to="/pro/biens/ajouter" class="font-bold text-green-700">Ajouter un bien</NuxtLink>
    </p>
    <label v-for="p in properties" :key="p.id" class="flex min-h-11 cursor-pointer items-center gap-2.5 border-b border-sand-200 text-[15px] last:border-b-0">
      <input v-model="model" type="checkbox" :value="p.id" class="h-4 w-4 flex-none accent-green-600">
      {{ p.name }}
    </label>
  </div>
</template>
