<script setup lang="ts">
/**
 * Fenêtre modale partagée par les espaces : voile flouté, carte arrondie, feuille du bas sur
 * mobile, défilement interne (le bouton d'action reste atteignable à 375 px, clavier ouvert).
 * Se ferme au ✕, à Échap et au voile — sauf si `dirty` : un formulaire entamé n'est pas perdu
 * sur un clic à côté. Remplace les coques recopiées dans chaque modale (`fixed inset-0 z-[90]…`).
 * Slot `aside` (fenêtre de connexion) : un panneau à gauche, à partir de la tablette (md) ; la
 * fenêtre passe alors à `asideWidth`. Sur mobile, il est masqué et la feuille garde son contenu.
 */
import { X } from '@lucide/vue'
import type { HelpTopic } from '~/utils/contact'

const props = withDefaults(defineProps<{
  open: boolean
  title?: string
  /** Largeur max sur tablette/ordinateur. */
  width?: string
  /** Formulaire modifié : le voile ne ferme plus, seul ✕ ou Annuler le font. */
  dirty?: boolean
  /** Lien d'aide WhatsApp en bas du contenu (paiement…) : voir LayoutHelpWhatsApp. */
  help?: HelpTopic
  /** Largeur totale à partir de md quand le slot `aside` est rempli (panneau compris). */
  asideWidth?: string
}>(), { width: '520px', dirty: false, help: undefined, asideWidth: '880px' })

const slots = useSlots()
const hasAside = computed(() => !!slots.aside)
/**
 * Avec un panneau, la largeur change à md : passée en variables, reprises par les classes. Le panneau
 * prend 42 % de la fenêtre, calculés sur sa largeur réelle (le voile a 1,5 rem de marge de chaque
 * côté) : un `pl-[42%]` se mesurerait sur l'écran, pas sur la fenêtre.
 */
const dialogStyle = computed(() => (hasAside.value
  ? {
      '--modal-w': props.width,
      '--modal-w-aside': props.asideWidth,
      '--modal-aside-w': `calc(min(${props.asideWidth}, 100vw - 3rem) * 0.42)`,
    }
  : { maxWidth: `min(${props.width}, 100vw)` }))

const emit = defineEmits<{ close: [] }>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !props.dirty) emit('close')
}

watch(() => props.open, isOpen => {
  if (!import.meta.client) return
  document.documentElement.style.overflow = isOpen ? 'hidden' : ''
  if (isOpen) window.addEventListener('keydown', onKey)
  else window.removeEventListener('keydown', onKey)
}, { immediate: true })

onBeforeUnmount(() => {
  if (!import.meta.client) return
  document.documentElement.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[90] flex animate-[im-veil_.22s_ease_both] items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-6"
      @click.self="!dirty && emit('close')"
    >
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="title || undefined"
        class="flex max-h-[calc(100dvh-1.5rem)] w-full animate-[im-rise_.25s_var(--ease-standard)_both] flex-col rounded-t-3xl bg-white font-body shadow-overlay sm:max-h-[85vh] sm:rounded-2xl"
        :class="hasAside && 'relative max-w-[min(var(--modal-w),100vw)] sm:overflow-hidden md:min-h-[min(600px,85vh)] md:max-w-[min(var(--modal-w-aside),100vw)] md:pl-[var(--modal-aside-w)]'"
        :style="dialogStyle"
      >
        <div v-if="hasAside" class="absolute inset-y-0 left-0 hidden w-[var(--modal-aside-w)] md:block">
          <slot name="aside" />
        </div>
        <div class="flex items-center justify-between gap-3 px-6 pb-2 pt-5">
          <h2 class="m-0 font-display text-[20px] font-bold tracking-[-.02em] text-[var(--text-primary)]">{{ title }}</h2>
          <button
            type="button"
            aria-label="Fermer"
            class="grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-pill bg-sand-100 text-[var(--text-secondary)] hover:bg-sand-200"
            @click="emit('close')"
          >
            <X class="h-[18px] w-[18px]" />
          </button>
        </div>
        <div class="flex-1 overflow-y-auto px-6 pb-5 pt-2">
          <slot />
          <LayoutHelpWhatsApp v-if="help" :topic="help" class="mt-4" />
        </div>
        <div v-if="$slots.footer" class="border-t border-[var(--border-subtle)] px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
