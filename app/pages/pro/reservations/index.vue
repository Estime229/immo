<script setup lang="ts">
import { CalendarCheck, Ticket } from '@lucide/vue'

definePageMeta({ layout: 'pro' })

/** Ancien onglet « Codes promo » de cette page : il a maintenant la sienne. */
const route = useRoute()
onMounted(() => { if (route.query.onglet === 'promo') navigateTo('/pro/reservations/codes-promo', { replace: true }) })
</script>

<template>
  <BookingList side="landlord">
    <template #action>
      <CoreButton size="sm" tone="secondary" class="inline-flex items-center gap-1.5" @click="navigateTo('/pro/reservations/codes-promo')"><Ticket class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />Codes promo</CoreButton>
    </template>
    <template #empty>
      <ProEmptyPanel :icon="CalendarCheck" title="Aucun séjour pour l'instant" text="Les séjours réservés en ligne apparaissent ici. Il faut un tarif à la nuit actif sur le logement pour l'ouvrir aux séjours.">
        <CoreButton tone="secondary" @click="navigateTo('/pro/tarifs')">Tarifs et disponibilité</CoreButton>
      </ProEmptyPanel>
    </template>
  </BookingList>
</template>
