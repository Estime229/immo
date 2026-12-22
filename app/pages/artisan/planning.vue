<script setup lang="ts">
/** Ancienne page « À faire » : la même liste que « En cours » de Mes interventions. Redirection gardée pour les liens déjà envoyés. */
definePageMeta({ layout: 'artisan', middleware: to => navigateTo({ path: '/artisan/missions', query: { ...to.query, tab: 'encours' } }, { replace: true }) })
</script>

<template>
  <div />
</template>
