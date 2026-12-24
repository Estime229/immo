<script setup lang="ts">
import { FileText } from '@lucide/vue'
import type { RecoveryDossier } from '~/types/recovery'
import { frDate } from '~/utils/dates'
import { dossierLine } from '~/utils/recovery'

/** Dossiers de recouvrement déjà demandés pour un bail, le plus récent en tête. */
defineProps<{ dossiers: RecoveryDossier[]; openingId: string | null; error?: string }>()
defineEmits<{ open: [RecoveryDossier] }>()
</script>

<template>
  <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
    <h2 class="m-0 text-[18px] font-bold">Dossiers de recouvrement</h2>
    <ul class="m-0 mt-1.5 list-none p-0">
      <li v-for="d in dossiers" :key="d.id" class="flex min-h-14 items-center gap-3 border-b border-sand-200 py-2.5 last:border-b-0 last:pb-0">
        <FileText class="h-5 w-5 flex-none text-[var(--text-secondary)]" :stroke-width="1.9" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="m-0 text-[15px] font-bold">{{ frDate(d.created_at, { day: 'numeric', month: 'long', year: 'numeric' }) }}</p>
          <p class="m-0 text-[14px] text-[var(--text-muted)]">{{ dossierLine(d) }}</p>
        </div>
        <button v-if="d.status === 'ready'" type="button" class="min-h-11 whitespace-nowrap px-2 text-[14px] font-bold text-green-700 disabled:opacity-60" :disabled="openingId === d.id" @click="$emit('open', d)">{{ openingId === d.id ? 'Ouverture…' : 'Ouvrir' }}</button>
        <CoreBadge v-else :tone="d.status === 'pending' ? 'warn' : 'danger'">{{ d.status === 'pending' ? 'En préparation' : 'Échec' }}</CoreBadge>
      </li>
    </ul>
    <p v-if="error" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
  </section>
</template>
