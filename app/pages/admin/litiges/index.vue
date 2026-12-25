<script setup lang="ts">
/** Litiges : cautions à trancher, puis signalements de type différend, nuisance, insalubrité… (liste partagée avec Maintenance). */
definePageMeta({ layout: 'admin', middleware: 'require-admin', requiredPermission: 'manage:leases' })
</script>

<template>
  <div>
    <AdminDepositQueue />
    <AdminSignalList kind="dispute" />
  </div>
</template>
