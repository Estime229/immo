<script setup lang="ts">
import { FileText, ImageOff } from '@lucide/vue'
import type { MessageItem } from '~/types/messaging'

/**
 * Pièce jointe d'un message : la photo s'affiche dans la conversation (chargée quand elle arrive à
 * l'écran), un document s'ouvre dans un nouvel onglet. Le fichier est protégé : il passe par l'API.
 */
const props = defineProps<{ message: MessageItem }>()

const url = useMessagingApi().attachmentDownloadUrl(props.message.id)
const { state, objectUrl, load } = useProtectedFile()
const isImage = computed(() => props.message.type === 'image')
const name = computed(() => (typeof props.message.metadata?.file_name === 'string' && props.message.metadata.file_name) || props.message.content || (isImage.value ? 'Photo' : 'Document'))

const box = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
onMounted(() => {
  if (!isImage.value || !box.value) return
  observer = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return
    observer?.disconnect()
    void load(url)
  }, { rootMargin: '300px' })
  observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())

const opening = ref(false)
async function open() {
  // L'onglet s'ouvre pendant le clic : après le chargement, Safari le bloquerait.
  const tab = window.open('', '_blank')
  opening.value = true
  if (!objectUrl.value) await load(url)
  opening.value = false
  if (objectUrl.value && tab) tab.location.href = objectUrl.value
  else tab?.close()
}
</script>

<template>
  <div ref="box">
    <template v-if="isImage">
      <!-- Taille fixe : la conversation ne saute pas quand la photo arrive. -->
      <button v-if="state !== 'error'" type="button" class="block h-[180px] w-[240px] max-w-full cursor-zoom-in overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-sand-100" :aria-label="`Agrandir la photo ${name}`" :disabled="!objectUrl" @click="open">
        <img v-if="objectUrl" :src="objectUrl" :alt="name" class="h-full w-full object-cover">
        <span v-else class="block h-full w-full animate-pulse bg-sand-200" />
      </button>
      <div v-else class="flex w-[240px] max-w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-3.5 text-[14px]">
        <ImageOff class="h-5 w-5 flex-none text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />
        <span class="min-w-0 flex-1">Photo indisponible. <button type="button" class="font-bold text-green-700 underline" @click="load(url)">Réessayer</button></span>
      </div>
    </template>
    <button v-else type="button" class="flex max-w-full items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-white p-3.5 text-left hover:border-[var(--border-default)]" :disabled="opening" @click="open">
      <span class="grid h-10 w-10 flex-none place-items-center rounded-md bg-green-50 text-green-700"><FileText class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" /></span>
      <span class="min-w-0">
        <span class="block truncate text-[15px] font-bold">{{ name }}</span>
        <span class="block text-[14px]" :class="state === 'error' ? 'text-danger-fg' : 'text-[var(--text-muted)]'">{{ opening ? 'Ouverture…' : state === 'error' ? 'Ouverture impossible. Réessayez.' : 'Ouvrir le document' }}</span>
      </span>
    </button>
  </div>
</template>
