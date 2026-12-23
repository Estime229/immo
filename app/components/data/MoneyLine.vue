<script setup lang="ts">
/** Ligne d'un décompte de prix ou d'un relevé. */
interface MoneyLineProps {
  label: string
  /** Montant pré-formaté, avec signe pour un mouvement */
  value: string
  tone?: 'default' | 'credit' | 'debit'
  /** Dernière ligne : filet au-dessus, corps gras */
  total?: boolean
}

const props = withDefaults(defineProps<MoneyLineProps>(), { tone: 'default', total: false })

const TONE_COLOR = {
  credit: 'text-ok-fg',
  debit: 'text-danger-fg'
} as const
</script>

<template>
  <div
    class="flex justify-between gap-3 font-mono"
    :class="[
      total ? 'mt-[7px] border-t border-[var(--border-subtle)] pt-[11px] text-[16px] font-bold' : 'py-[6px] text-[14px] font-normal',
      props.tone === 'default' ? (total ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]') : TONE_COLOR[props.tone]
    ]"
  >
    <span class="min-w-0">{{ label }}</span><span class="flex-none whitespace-nowrap">{{ value }}</span>
  </div>
</template>
