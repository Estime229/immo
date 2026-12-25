<script setup lang="ts">
import { ImageOff } from '@lucide/vue'
import { fetchProtectedBlob } from '~/utils/protectedFile'

/**
 * Photos protégées en vignettes (signalement, retenue sur une caution), lues une par une ; un clic
 * les agrandit. L'API n'en donne que le nombre : `urlAt` donne l'adresse de chacune.
 */
const props = defineProps<{ count: number; urlAt: (index: number) => string }>()
const { accessToken } = useApiAuth()

type Photo = { url: string; failed: boolean }
const photos = ref<Photo[]>([])
const zoomed = ref<number | null>(null)
let gone = false

async function loadOne(i: number) {
  photos.value[i] = { url: '', failed: false }
  try {
    const { blob } = await fetchProtectedBlob(props.urlAt(i), accessToken.value)
    if (gone) return
    photos.value[i] = { url: URL.createObjectURL(blob), failed: false }
  } catch {
    photos.value[i] = { url: '', failed: true }
  }
}
/** Une photo ajoutée après coup : seules les nouvelles sont chargées. */
function loadMissing() {
  for (let i = photos.value.length; i < props.count; i++) void loadOne(i)
}
onMounted(loadMissing)
watch(() => props.count, loadMissing)
onBeforeUnmount(() => {
  gone = true
  for (const p of photos.value) if (p.url) URL.revokeObjectURL(p.url)
})

function open(i: number) {
  if (photos.value[i]?.failed) void loadOne(i)
  else if (photos.value[i]?.url) zoomed.value = i
}
function move(step: number) {
  if (zoomed.value !== null) zoomed.value += step
}
</script>

<template>
  <div class="contents">
    <button
      v-for="(p, i) in photos"
      :key="i"
      type="button"
      class="grid h-[88px] w-[88px] flex-none cursor-pointer place-items-center overflow-hidden rounded-md bg-sand-200 text-center text-[13px] font-bold text-[var(--text-secondary)] sm:h-[104px] sm:w-[104px]"
      :aria-label="p.failed ? `Photo ${i + 1} non chargée, réessayer` : `Agrandir la photo ${i + 1}`"
      @click="open(i)"
    >
      <img v-if="p.url && !p.failed" :src="p.url" alt="" class="h-full w-full object-cover" @error="p.failed = true">
      <span v-else-if="p.failed" class="flex flex-col items-center gap-1"><ImageOff class="h-5 w-5 text-[var(--text-faint)]" :stroke-width="1.9" aria-hidden="true" />Réessayer</span>
      <span v-else class="h-full w-full animate-pulse bg-sand-200" />
    </button>
    <CoreModal :open="zoomed !== null" :title="`Photo ${(zoomed ?? 0) + 1} sur ${count}`" width="820px" @close="zoomed = null">
      <img v-if="zoomed !== null" :src="photos[zoomed]?.url" :alt="`Photo ${zoomed + 1}`" class="mx-auto block max-h-[65vh] max-w-full rounded-md object-contain">
      <template v-if="count > 1" #footer>
        <div class="flex justify-between gap-2.5">
          <CoreButton size="sm" tone="secondary" :disabled="zoomed === 0" @click="move(-1)">Précédente</CoreButton>
          <CoreButton size="sm" tone="secondary" :disabled="!photos[(zoomed ?? 0) + 1]?.url" @click="move(1)">Suivante</CoreButton>
        </div>
      </template>
    </CoreModal>
  </div>
</template>
