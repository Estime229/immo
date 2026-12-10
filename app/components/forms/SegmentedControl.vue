<script setup lang="ts">
/** Bascule entre deux ou trois vues d'un même contenu (Liste/Carte, Location/Séjour). */
interface SegmentedOption {
  value: string
  label: string
}
interface SegmentedControlProps {
  options: Array<string | SegmentedOption>
  modelValue: string
  size?: 'sm' | 'md'
}

withDefaults(defineProps<SegmentedControlProps>(), { size: 'md' })
defineEmits<{ 'update:modelValue': [value: string] }>()

function optionValue(o: string | SegmentedOption) {
  return typeof o === 'string' ? o : o.value
}
function optionLabel(o: string | SegmentedOption) {
  return typeof o === 'string' ? o : o.label
}
</script>

<template>
  <!-- Libellés sur une ligne : trois options tiennent sur un téléphone de 360 px ; plus étroit, la barre défile. -->
  <div class="inline-flex max-w-full gap-1 overflow-x-auto rounded-pill bg-[var(--surface-sunken)] p-1">
    <button
      v-for="o in options"
      :key="optionValue(o)"
      type="button"
      class="flex-none whitespace-nowrap rounded-pill font-body font-bold transition-all duration-[var(--duration-base)]"
      :class="[
        size === 'sm' ? 'px-3 py-2 text-[13.5px] sm:px-4 sm:text-[14px]' : 'px-4 py-[10px] text-[15px] sm:px-5',
        optionValue(o) === modelValue ? 'bg-white text-green-900 shadow-[0_2px_8px_rgba(26,23,20,.12)]' : 'bg-transparent text-[var(--text-secondary)]'
      ]"
      @click="$emit('update:modelValue', optionValue(o))"
    >{{ optionLabel(o) }}</button>
  </div>
</template>
