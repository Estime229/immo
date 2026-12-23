<script setup lang="ts">
import { ImagePlus, X } from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { prepareUpload } from '~/utils/uploadFile'
import { imagesPayload } from '~/utils/propertyForm'
import { photoRemovalWarning, sortMedia } from '~/utils/proProperties'

/** Photos d'un bien : ajout compressé, retrait confirmé, photo principale. Chaque geste s'enregistre aussitôt. */
const props = defineProps<{ property: PropertySearchResult }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const propertiesApi = useLandlordPropertiesApi()
const { canAct, requireVerified } = useVerification()
/** Compte non vérifié : cette fenêtre se ferme pour laisser voir celle qui explique la vérification. */
function verified() {
  if (!canAct.value) emit('close')
  return requireVerified('modifier les photos')
}
function formatError(e: unknown, fallback: string) {
  return e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
}
const sortedMedia = computed(() => sortMedia(props.property.media))

const uploading = ref(false)
const uploadError = ref('')
async function addPhoto(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploading.value = true
  uploadError.value = ''
  try {
    const ready = await prepareUpload(file)
    if (ready.error !== null) {
      uploadError.value = ready.error
      return
    }
    const uploaded = await propertiesApi.uploadImage(ready.file)
    await propertiesApi.addMedia(props.property.id, uploaded.url, { isPrimary: props.property.media.length === 0, rank: props.property.media.length + 1 })
    emit('changed')
  } catch (e2) {
    uploadError.value = formatError(e2, "L'envoi a échoué.")
  } finally {
    uploading.value = false
    input.value = ''
  }
}
const photoBusy = ref(false)
const confirmPhotoId = ref<string | null>(null)
const removalWarning = computed(() => photoRemovalWarning(sortedMedia.value.length))
const confirmingPrimary = computed(() => !!sortedMedia.value.find(m => m.id === confirmPhotoId.value)?.is_primary)
function askRemovePhoto(id: string) {
  if (!verified()) return
  confirmPhotoId.value = id
}
async function changePhotos(change: { removeId?: string; primaryId?: string }) {
  // Retirer une photo ou changer la principale passe par `PATCH /property/:id` (vérification exigée) ; en ajouter une, non.
  if (!verified()) return
  photoBusy.value = true
  uploadError.value = ''
  try {
    const media = sortedMedia.value.map(m => ({ id: m.id, url: m.url, is_primary: !!m.is_primary }))
    await propertiesApi.update(props.property.id, { images: imagesPayload(media, change) })
    confirmPhotoId.value = null
    emit('changed')
  } catch (e) {
    uploadError.value = formatError(e, 'La modification des photos a échoué.')
  } finally {
    photoBusy.value = false
  }
}
</script>

<template>
  <CoreModal open title="Photos" width="720px" :dirty="uploading || photoBusy" @close="emit('close')">
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
      <div v-for="m in sortedMedia" :key="m.id" class="relative h-[124px] overflow-hidden rounded-md bg-sand-200 bg-cover bg-center" :class="confirmPhotoId === m.id ? 'ring-2 ring-danger-fg' : ''" :style="{ backgroundImage: `url(${m.url})` }">
        <CoreBadge v-if="m.is_primary" tone="onPhoto" class="absolute left-1.5 top-1.5">Principale</CoreBadge>
        <div class="absolute inset-x-1.5 bottom-1.5 flex gap-1.5">
          <button v-if="!m.is_primary" type="button" class="h-9 min-w-0 flex-1 truncate rounded-sm bg-white/95 px-2 text-[13px] font-bold text-sand-900 disabled:opacity-50" :disabled="photoBusy" @click="changePhotos({ primaryId: m.id })">Principale</button>
          <div v-else class="flex-1" />
          <button type="button" class="grid h-11 w-11 flex-none place-items-center rounded-sm bg-white/95 text-danger-fg disabled:opacity-50" :disabled="photoBusy" aria-label="Retirer la photo" @click="askRemovePhoto(m.id)">
            <X class="h-4 w-4" :stroke-width="2" />
          </button>
        </div>
      </div>
      <label class="grid h-[124px] cursor-pointer place-items-center rounded-md border-[1.5px] border-dashed border-[var(--border-default)] text-center text-[var(--text-muted)] hover:border-green-600">
        <span class="flex flex-col items-center gap-1.5 text-[14px] font-semibold">
          <ImagePlus class="h-5 w-5" :stroke-width="1.9" />{{ uploading ? 'Envoi…' : 'Ajouter' }}
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp" class="hidden" :disabled="uploading" @change="addPhoto">
      </label>
    </div>
    <CoreInlineConfirm
      v-if="confirmPhotoId"
      class="mt-3.5"
      tone="danger"
      :message="confirmingPrimary ? 'Retirer la photo principale ? La suivante deviendra la photo de l\'annonce.' : 'Retirer cette photo de l\'annonce ?'"
      confirm-label="Retirer"
      :loading="photoBusy"
      @confirm="changePhotos({ removeId: confirmPhotoId! })"
      @cancel="confirmPhotoId = null"
    >
      <p v-if="removalWarning" class="m-0 text-[14px] text-danger-fg-deep">{{ removalWarning }}</p>
    </CoreInlineConfirm>
    <p class="mb-0 mt-3 text-[13px] text-[var(--text-faint)]">JPG, PNG ou WebP : les photos lourdes sont réduites automatiquement. La photo principale est celle de l'annonce.</p>
    <p v-if="uploadError" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg">{{ uploadError }}</p>

    <template #footer>
      <CoreButton full-width tone="secondary" @click="emit('close')">Terminé</CoreButton>
    </template>
  </CoreModal>
</template>
