<script setup lang="ts">
/**
 * Un seul bandeau d'erreur pour la page (audit « utilisateur le moins instruit », D7) : quand
 * plusieurs blocs échouent, une connexion faible n'empile plus trois ou quatre encadrés rouges.
 * Les blocs concernés gardent une ligne grise discrète (« Pas disponible pour le moment. ») ;
 * « Réessayer » relance tout ce qui a échoué.
 */
withDefaults(defineProps<{ text?: string }>(), { text: "Une partie de la page n'a pas pu se charger." })
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <FeedbackAlertBanner tone="warn">
    {{ text }}
    <button type="button" class="ml-1 min-h-11 font-bold underline underline-offset-4" @click="emit('retry')">Réessayer</button>
  </FeedbackAlertBanner>
</template>
