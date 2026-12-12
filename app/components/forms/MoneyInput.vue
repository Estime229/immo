<script setup lang="ts">
import { applyMoneyInput, formatMoneyInput } from '~/utils/moneyInput'

/**
 * Champ montant Ekaaro : même habit que FormsInput, mais on ne tape que des chiffres, groupés par
 * trois pendant la frappe (« 150 000 ») et suivis de « FCFA ». Le modèle reste « 150000 ».
 */
interface MoneyInputProps {
  label?: string
  hint?: string
  invalid?: boolean
  modelValue?: string | number | null
  placeholder?: string
  /** Unité affichée au bout du champ ; « FCFA » par défaut. */
  suffix?: string
}

const props = withDefaults(defineProps<MoneyInputProps>(), { invalid: false, suffix: 'FCFA' })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

defineOptions({ inheritAttrs: false })
const attrs = useAttrs()
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

const display = computed(() => formatMoneyInput(props.modelValue))

function onInput(e: Event) {
  emit('update:modelValue', applyMoneyInput(e))
}
</script>

<template>
  <label class="block font-body" v-bind="rootAttrs">
    <span v-if="label" class="mb-[7px] block text-[14px] font-bold">{{ label }}</span>
    <span
      class="flex h-12 items-center gap-2 rounded-md border bg-[var(--surface-input)] px-[15px] focus-within:border-green-600"
      :class="invalid ? 'border-danger-border' : 'border-[var(--border-default)]'"
    >
      <input
        v-bind="inputAttrs"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        :placeholder="placeholder"
        :value="display"
        class="h-full min-w-0 flex-1 border-0 bg-transparent font-mono text-[16px] text-[var(--text-primary)] outline-none"
        @input="onInput"
      >
      <span v-if="suffix" class="flex-none font-mono text-[15px] font-bold text-[var(--text-faint)]">{{ suffix }}</span>
    </span>
    <span
      v-if="hint"
      class="mt-[7px] block text-[14px]"
      :class="invalid ? 'text-danger-fg' : 'text-[var(--text-faint)]'"
    >{{ hint }}</span>
  </label>
</template>
