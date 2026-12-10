<script setup lang="ts">
/** Bandeau d'alerte en tête de tableau de bord — un fait daté et chiffré, plus une action. */
interface AlertBannerProps {
  tone?: 'danger' | 'warn' | 'ok' | 'info'
  actionLabel?: string
}

const props = withDefaults(defineProps<AlertBannerProps>(), { tone: 'danger' })
const emit = defineEmits<{ action: [] }>()

const TONE = {
  danger: { bg: 'bg-danger-bg', border: 'border-danger-border', dot: 'bg-danger-fg', fg: 'text-danger-fg-deep', btn: 'bg-danger-fg' },
  warn: { bg: 'bg-warn-bg', border: 'border-warn-border', dot: 'bg-warn-fg', fg: 'text-warn-fg-deep', btn: 'bg-warn-fg' },
  ok: { bg: 'bg-ok-bg', border: 'border-ok-border', dot: 'bg-ok-fg', fg: 'text-green-900', btn: 'bg-green-600' },
  info: { bg: 'bg-info-bg', border: 'border-info-border', dot: 'bg-info-fg', fg: 'text-info-fg-deep', btn: 'bg-info-fg' }
} as const

const t = computed(() => TONE[props.tone])
</script>

<template>
  <!-- Sur téléphone, le bouton passe sous le texte, pleine largeur : à côté, il réduisait le texte à une colonne de quatre ou cinq lignes. -->
  <div class="flex flex-wrap items-center gap-x-[15px] gap-y-3 rounded-lg border px-5 py-4 font-body" :class="[t.bg, t.border]">
    <p class="m-0 flex min-w-0 flex-1 basis-[240px] items-baseline gap-[15px] text-[16px] font-semibold" :class="t.fg">
      <span class="h-[9px] w-[9px] flex-none -translate-y-px rounded-pill" :class="t.dot" aria-hidden="true" />
      <span class="min-w-0"><slot /></span>
    </p>
    <button
      v-if="actionLabel"
      type="button"
      class="min-h-11 w-full whitespace-nowrap rounded-pill px-[18px] py-[10px] font-body text-[15px] font-bold text-white sm:w-auto"
      :class="t.btn"
      @click="emit('action')"
    >{{ actionLabel }}</button>
  </div>
</template>
