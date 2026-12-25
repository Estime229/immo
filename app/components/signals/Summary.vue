<script setup lang="ts">
import type { SignalSummary } from '~/types/tenant'
import { isUrgentSignal, signalAuthor, signalPlace, signalState, SIGNAL_TYPE_LABEL, type SignalSide } from '~/utils/signals'
import { signalIcon } from '~/utils/signalIcons'
import { frDate } from '~/utils/dates'

/**
 * Haut de la page d'un signalement : le problème, où il en est, la description et les photos.
 * Slots : `steps` (suivi du locataire), `photos` (ajout d'une photo), `actions` (les boutons).
 */
const props = defineProps<{ signal: SignalSummary; side: SignalSide }>()
const signalsApi = useSignalsApi()
const status = computed(() => signalState(props.signal, props.side))
const urgent = computed(() => isUrgentSignal(props.signal))
const author = computed(() => (props.side === 'landlord' ? signalAuthor(props.signal) : ''))
const slots = useSlots()
const hasPhotos = computed(() => props.signal.attachment_count > 0 || !!slots.photos)
</script>

<template>
  <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
    <div class="flex items-start gap-3.5">
      <span class="grid h-11 w-11 flex-none place-items-center rounded-md" :class="urgent ? 'bg-danger-bg text-danger-fg' : 'bg-sand-200 text-[var(--text-secondary)]'"><component :is="signalIcon(signal.signal_type)" class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" /></span>
      <div class="min-w-0 flex-1">
        <h2 class="m-0 font-display text-[21px] font-bold leading-tight tracking-[-.02em] [overflow-wrap:anywhere] sm:text-[24px]">{{ signal.title }}</h2>
        <p class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">{{ SIGNAL_TYPE_LABEL[signal.signal_type] }} · {{ signalPlace(signal) }}</p>
        <p class="mb-0 mt-2.5 flex flex-wrap gap-2">
          <CoreBadge v-if="urgent" tone="danger">Urgent</CoreBadge>
          <CoreBadge :tone="status.tone">{{ status.text }}</CoreBadge>
        </p>
      </div>
    </div>

    <slot name="steps" />

    <p class="mb-0 mt-5 whitespace-pre-line text-[16px] leading-[1.6] text-[var(--text-primary)] [overflow-wrap:anywhere]">{{ signal.description }}</p>
    <div v-if="hasPhotos" class="mt-4 flex flex-wrap gap-2.5">
      <DataProtectedPhotos v-if="signal.attachment_count > 0" :key="signal.id" :count="signal.attachment_count" :url-at="i => signalsApi.attachmentDownloadUrl(signal.id, i)" />
      <slot name="photos" />
    </div>
    <p class="mb-0 mt-4 text-[14px] text-[var(--text-muted)]">Signalé le {{ frDate(signal.created_at, { day: 'numeric', month: 'long', year: 'numeric' }) }}<template v-if="author"> par {{ author }}</template></p>

    <div v-if="$slots.actions" class="mt-4.5 border-t border-sand-200 pt-4.5"><slot name="actions" /></div>
  </section>
</template>
