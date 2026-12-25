<script setup lang="ts">
import { Plus, TriangleAlert } from '@lucide/vue'

definePageMeta({ layout: 'locataire' })

const list = ref<{ reload: () => void } | null>(null)
const reportOpen = useReportModal()
/** `TenantReportModal` est monté dans le layout : on recharge à sa fermeture, il ne peut pas émettre vers cette page. */
watch(reportOpen, (open, wasOpen) => { if (!open && wasOpen) list.value?.reload() })
</script>

<template>
  <SignalsList ref="list" side="tenant">
    <template #action>
      <CoreButton @click="reportOpen = true"><span class="inline-flex items-center gap-1.5"><Plus class="h-4 w-4" :stroke-width="2.2" />Signaler un problème</span></CoreButton>
    </template>
    <template #empty>
      <!-- Pas de second bouton : « Signaler un problème » est juste au-dessus. -->
      <FeedbackEmptyState
        :icon="TriangleAlert"
        title="Aucun signalement pour l'instant"
        description="Une panne, une fuite, un souci dans les parties communes ? Signalez-le : votre propriétaire est prévenu et vous suivez l'avancement ici."
      />
    </template>
  </SignalsList>
</template>
