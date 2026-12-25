<script setup lang="ts">
import type { Deposit } from '~/types/deposit'
import { CLAIM_PHOTOS_MAX, CLAIM_REASON_MIN, claimProblem, claimTotal, depositDay, rentReason } from '~/utils/deposit'
import { itemStateLabel } from '~/utils/inventories'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/**
 * Demander une retenue sur la caution : les loyers impayés à cocher (la facture suffit), puis les
 * dégâts ou charges, avec un motif et des photos. `degradations` : ce qui a changé entre les deux
 * états des lieux, à reprendre d'un clic dans le motif.
 */
interface Degradation { room: string; item: string; from: string; to: string }
const props = defineProps<{ deposit: Deposit; tenantName: string; degradations: Degradation[] }>()
const emit = defineEmits<{ close: []; sent: [deposit: Deposit] }>()

const depositsApi = useDepositsApi()
const photosApi = useInventoryPhotos()

const picked = ref<string[]>([])
const other = ref('')
const reason = ref('')
const photos = ref<string[]>([])
const busy = ref(false)
const error = ref('')

const draft = computed(() => ({
  invoices: props.deposit.unpaid_invoices.filter(i => picked.value.includes(i.id)),
  other: Number(other.value) || 0,
  reason: reason.value,
  photos: photos.value.length
}))
const total = computed(() => claimTotal(draft.value))
const problem = computed(() => claimProblem(draft.value, props.deposit.deposit_amount))
const dirty = computed(() => total.value > 0 || !!reason.value.trim() || photos.value.length > 0)
/** Loyers seuls : la facture suffit, motif et photos sont facultatifs. */
const optional = computed(() => (!draft.value.other && draft.value.invoices.length ? ' (facultatif)' : ''))

function sentence(d: Degradation) {
  return `${d.room}, ${d.item.toLowerCase()} : ${itemStateLabel(d.from).toLowerCase()} à l'entrée, ${itemStateLabel(d.to).toLowerCase()} à la sortie.`
}
const suggestions = computed(() => props.degradations.map(sentence).filter(s => !reason.value.includes(s)))
function addSentence(s: string) {
  reason.value = [reason.value.trim(), s].filter(Boolean).join('\n').slice(0, 1000)
}
/** Plusieurs photos choisies d'un coup : celles au-delà de la limite ne sont pas gardées. */
function addPhoto(url: string) {
  if (photos.value.length < CLAIM_PHOTOS_MAX) photos.value = [...photos.value, url]
}

async function send() {
  busy.value = true
  error.value = ''
  const { invoices } = draft.value
  const text = reason.value.trim()
  try {
    emit('sent', await depositsApi.claim(props.deposit.id, {
      amount: total.value,
      reason: text.length >= CLAIM_REASON_MIN ? text : rentReason(invoices),
      photos: photos.value,
      invoice_ids: invoices.map(i => i.id)
    }))
  } catch (e) {
    error.value = e instanceof ApiRequestError ? errorText(e.mapped, "La demande n'a pas pu être envoyée.") : "La demande n'a pas pu être envoyée."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Demander une retenue" save="Envoyer la demande" saving="Envoi…" width="560px" :busy="busy" :error="error" :disabled="!total || !!problem" :dirty="dirty" @close="emit('close')" @save="send">
    <p class="mb-4 mt-0 text-[15px] leading-[1.55] text-[var(--text-secondary)] first-letter:uppercase">{{ tenantName }} peut accepter ou refuser votre demande. Une fois envoyée, elle ne se modifie plus.</p>

    <fieldset v-if="deposit.unpaid_invoices.length" class="m-0 mb-4.5 min-w-0 border-0 p-0">
      <legend class="mb-[7px] p-0 text-[14px] font-bold">Loyers impayés à retenir</legend>
      <label v-for="i in deposit.unpaid_invoices" :key="i.id" class="flex min-h-12 cursor-pointer items-center gap-3 border-b border-sand-200 text-[15px] last:border-b-0">
        <input v-model="picked" type="checkbox" :value="i.id" class="h-5 w-5 flex-none accent-green-600">
        <span class="min-w-0 flex-1">{{ depositDay(i.due_date) }}</span>
        <span class="flex-none font-mono text-[14px] font-bold">{{ formatFcfa(i.amount) }}</span>
      </label>
    </fieldset>

    <FormsMoneyInput v-model="other" :label="deposit.unpaid_invoices.length ? 'Dégâts ou charges' : 'Montant à retenir'" placeholder="0" />

    <label class="mt-4 block">
      <span class="mb-[7px] block text-[14px] font-bold">Motif{{ optional }}</span>
      <textarea v-model="reason" rows="4" maxlength="1000" placeholder="Ce qui est abîmé ou dû, et le prix de la réparation." class="w-full resize-y rounded-md border border-[var(--border-default)] bg-[var(--surface-input)] p-3 text-[16px] outline-none focus:border-green-600" />
    </label>
    <div v-if="suggestions.length" class="mt-2">
      <p class="m-0 text-[14px] text-[var(--text-muted)]">Changé entre les deux états des lieux, à ajouter au motif :</p>
      <div class="mt-1.5 flex flex-col items-start gap-2">
        <button v-for="s in suggestions" :key="s" type="button" class="min-h-11 rounded-md border border-[var(--border-default)] bg-white px-3 py-2 text-left text-[14px] font-semibold text-[var(--text-secondary)] hover:border-green-600" @click="addSentence(s)">+ {{ s }}</button>
      </div>
    </div>

    <div class="mt-4">
      <p class="m-0 text-[14px] font-bold">Photos{{ optional }}</p>
      <EdlPhotoStrip :api="photosApi" :inventory-id="null" :urls="photos" gallery editable @added="addPhoto" @remove-url="u => { photos = photos.filter(p => p !== u) }" />
      <p v-if="photos.length >= CLAIM_PHOTOS_MAX" class="mb-0 mt-1 text-[14px] text-[var(--text-muted)]">{{ CLAIM_PHOTOS_MAX }} photos au plus.</p>
    </div>

    <div v-if="total" class="mt-4.5">
      <DataMoneyLine label="Caution" :value="formatFcfa(deposit.deposit_amount)" />
      <DataMoneyLine label="Retenue demandée" :value="formatFcfa(total)" />
      <DataMoneyLine v-if="total <= deposit.deposit_amount" label="Rendu au locataire" :value="formatFcfa(deposit.deposit_amount - total)" total />
    </div>
    <p v-if="problem" class="mb-0 mt-3 text-[14px] font-semibold text-warn-fg-deep">{{ problem }}</p>
  </CoreFormModal>
</template>
