<script setup lang="ts">
import type { MyReview } from '~/types/property'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Avis après une visite réalisée (`POST /reviews`) : une note et un commentaire facultatif. L'API
 * n'accepte qu'un avis par visite, sans modification ni suppression, et l'affiche avec le nom : on
 * le dit avant l'envoi.
 */
const props = defineProps<{ visitId: string; unitName: string }>()
const emit = defineEmits<{ close: []; sent: [review: MyReview] }>()

const reviewsApi = useReviewsApi()
const rating = ref(0)
const comment = ref('')
const busy = ref(false)
const error = ref('')

async function send() {
  busy.value = true
  error.value = ''
  try {
    emit('sent', await reviewsApi.create({ visit_id: props.visitId, rating: rating.value, comment: comment.value.trim() || undefined }))
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'avis n'a pas pu être envoyé.") : "L'avis n'a pas pu être envoyé."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Donner mon avis" save="Publier mon avis" saving="Envoi…" :busy="busy" :error="error" :disabled="!rating" :dirty="!!rating || !!comment.trim()" @close="emit('close')" @save="send">
    <p class="mb-4 mt-0 text-[15px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">Votre visite : {{ unitName }}</p>
    <FormsStarRating v-model="rating" label="Votre note" />
    <label class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Votre commentaire (facultatif)</span>
      <textarea v-model="comment" rows="3" maxlength="1000" placeholder="État du logement, quartier, accueil…" class="w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
    <p class="mb-0 mt-3 text-[14px] leading-[1.5] text-[var(--text-muted)]">Votre avis s'affiche sur l'annonce avec votre nom. Vous ne pourrez plus le modifier.</p>
  </CoreFormModal>
</template>
