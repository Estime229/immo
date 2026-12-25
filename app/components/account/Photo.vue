<script setup lang="ts">
import { Camera, LoaderCircle } from '@lucide/vue'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { prepareAvatarUpload } from '~/utils/uploadFile'

/** En-tête du profil, commun aux trois espaces : photo, nom, rôle (slot pour un complément), et le changement de photo. */
defineProps<{ subtitle: string }>()

const user = useAuthUser()
const authApi = useAuthApi()
const userApi = useUserApi()
const name = computed(() => {
  const u = user.value
  return u ? `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email : ''
})

const uploading = ref(false)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)
async function onSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  error.value = ''
  try {
    const ready = await prepareAvatarUpload(file)
    if (ready.error || !ready.file) { error.value = ready.error || "La photo n'a pas pu être préparée."; return }
    await userApi.uploadAvatar(ready.file)
    await authApi.fetchMe()
  } catch (err) {
    error.value = err instanceof ApiRequestError ? errorText(err.mapped, "L'envoi de la photo a échoué.") : "L'envoi de la photo a échoué."
  } finally {
    uploading.value = false
    if (input.value) input.value.value = ''
  }
}
</script>

<template>
  <section class="flex items-center gap-4 rounded-card bg-white p-5 shadow-soft sm:px-6">
    <div class="relative flex-none">
      <CoreAvatar :name="name" :avatar-url="user?.avatar_url" :size="72" color="var(--color-green-700)" />
      <span class="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-pill border-2 border-white bg-green-600 text-white" aria-hidden="true">
        <LoaderCircle v-if="uploading" class="h-3.5 w-3.5 animate-spin" :stroke-width="2" />
        <Camera v-else class="h-3.5 w-3.5" :stroke-width="2" />
      </span>
    </div>
    <div class="min-w-0 flex-1">
      <p class="m-0 font-display text-xl font-bold tracking-[-.02em] [overflow-wrap:anywhere]">{{ name }}</p>
      <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">{{ subtitle }}</p>
      <slot />
      <label class="mt-1 inline-flex min-h-[40px] cursor-pointer items-center text-[15px] font-bold text-green-700 underline underline-offset-[3px]" :class="{ 'pointer-events-none opacity-60': uploading }">
        {{ uploading ? 'Envoi de la photo…' : user?.avatar_url ? 'Changer la photo' : 'Ajouter une photo' }}
        <input ref="input" type="file" accept="image/*" class="hidden" :disabled="uploading" @change="onSelected">
      </label>
      <p v-if="error" class="m-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ error }}</p>
    </div>
  </section>
</template>
