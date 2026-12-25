<script setup lang="ts">
/**
 * Fenêtre d'une modification : les champs (slot), l'erreur, puis Annuler et Enregistrer. Le curseur
 * se place dans le premier champ, et Entrée enregistre.
 */
withDefaults(defineProps<{
  title: string
  save?: string
  saving?: string
  busy: boolean
  error?: string
  /** Rien à enregistrer, ou saisie incomplète. */
  disabled?: boolean
  /** Saisie entamée : un clic à côté ne ferme plus. */
  dirty?: boolean
  width?: string
}>(), { save: 'Enregistrer', saving: 'Enregistrement…', error: '', disabled: false, dirty: false, width: '480px' })
const emit = defineEmits<{ close: []; save: [] }>()

const id = useId()
const form = ref<HTMLFormElement | null>(null)
onMounted(async () => {
  await nextTick()
  form.value?.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=date]), textarea')?.focus()
})
</script>

<template>
  <CoreModal open :title="title" :width="width" :dirty="dirty" @close="emit('close')">
    <form :id="id" ref="form" novalidate @submit.prevent="!busy && !disabled && emit('save')">
      <slot />
      <p v-if="error" class="mb-0 mt-3 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <div class="flex justify-end gap-2.5">
        <CoreButton type="button" tone="secondary" :disabled="busy" @click="emit('close')">Annuler</CoreButton>
        <CoreButton type="submit" :form="id" :disabled="busy || disabled">{{ busy ? saving : save }}</CoreButton>
      </div>
    </template>
  </CoreModal>
</template>
