<script setup lang="ts">
/**
 * Ancienne adresse des favoris du locataire. Il n'y a plus qu'une page Favoris pour tout le site,
 * `/favoris` (audit Airbnb F3) : celle-ci y redirige, pour que les liens déjà envoyés (e-mails,
 * notifications, favoris du navigateur) continuent de mener quelque part. La redirection se fait
 * avant les gardes de navigation : un visiteur non connecté arrive sur `/favoris`, pas sur la connexion.
 */
definePageMeta({
  redirect: to => ({ path: '/favoris', query: to.query })
})
</script>

<template>
  <div />
</template>
