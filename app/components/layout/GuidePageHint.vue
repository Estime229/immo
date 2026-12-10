<script setup lang="ts">
import { hintForPath } from '~/utils/guideHints'

/** Conseil de la page courante, monté une fois par layout au-dessus du contenu. */
const route = useRoute()
const hint = computed(() => hintForPath(route.path))
</script>

<template>
  <LayoutGuideHint v-if="hint" :id="hint.key" :key="hint.key" class="mb-4.5">{{ hint.text }}</LayoutGuideHint>
</template>
