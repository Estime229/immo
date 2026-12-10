<script setup lang="ts">
import type { VerificationSpace } from '~/utils/kycStatus'

/**
 * Sur la page Aide : réafficher ce que l'utilisateur a fermé — les conseils de page (« Compris »)
 * et le parcours « Bien démarrer » du tableau de bord. N'apparaît que s'il y a quelque chose à rendre.
 */
const props = defineProps<{ space: VerificationSpace; home: string }>()
const checklist = useGuideChecklist(props.space)
const hints = useSeenHints()
const visible = computed(() => checklist.dismissed.value || hints.anySeen.value)
function show() {
  checklist.restore()
  hints.resetAll()
  navigateTo(props.home)
}
</script>

<template>
  <div v-if="visible" class="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-[var(--border-default)] bg-white px-5 py-3.5">
    <p class="m-0 min-w-0 flex-1 basis-[200px] text-[15px] text-[var(--text-muted)]">Vous avez fermé des conseils.</p>
    <CoreButton size="sm" tone="secondary" @click="show">Les revoir</CoreButton>
  </div>
</template>
