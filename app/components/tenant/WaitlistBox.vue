<script setup lang="ts">
import { BellRing } from '@lucide/vue'
import type { WaitlistEntry } from '~/types/tenant'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { frDate } from '~/utils/dates'
import { takenUnitLabel, waitlistPending } from '~/utils/waitlist'

/**
 * Annonce d'un logement qui n'est pas libre : s'inscrire pour être prévenu, ou quitter la liste.
 * L'API prévient une seule fois par inscription : si le logement a été repris depuis, se réinscrire
 * remplace l'ancienne inscription.
 */
const props = defineProps<{ unitId: string; unitStatus: string; ownerId: string }>()

const user = useAuthUser()
const waitlistApi = useWaitlistApi()
const { openAuth } = useAuthModal()

const entry = ref<WaitlistEntry | null>(null)
const state = ref<'loading' | 'ready'>('loading')
const busy = ref(false)
const error = ref('')
const own = computed(() => !!user.value && user.value.id === props.ownerId)
const waiting = computed(() => waitlistPending(entry.value))

async function load() {
  error.value = ''
  if (!user.value || own.value) entry.value = null
  else {
    try {
      entry.value = (await waitlistApi.fetchMine()).find(w => w.unit_id === props.unitId) ?? null
    } catch {
      // Inscription inconnue : le bouton reste proposé, l'API refuse un doublon.
      entry.value = null
    }
  }
  state.value = 'ready'
}
onMounted(load)
watch(() => [props.unitId, user.value?.id], load)

async function run(action: () => Promise<unknown>, fallback: string) {
  busy.value = true
  error.value = ''
  try {
    await action()
    await load()
  } catch (e) {
    // Déjà inscrit (409) ou déjà retiré (404) depuis un autre appareil : on relit, sans erreur.
    const settled = e instanceof ApiRequestError && (e.status === 409 || e.status === 404)
    if (settled) await load()
    else error.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
  } finally {
    busy.value = false
  }
}
async function join() {
  if (!user.value) {
    openAuth({
      reason: 'être prévenu quand ce logement se libère',
      initialRole: 'locataire',
      onSuccess: async () => {
        await load()
        if (!own.value && !waiting.value) await join()
      }
    })
    return
  }
  const me = user.value.id
  await run(async () => {
    if (entry.value) await waitlistApi.removeEntry(props.unitId, me)
    await waitlistApi.join(props.unitId)
  }, 'L\'inscription n\'a pas pu être enregistrée.')
}
function leave() {
  const me = user.value?.id
  if (me) return run(() => waitlistApi.removeEntry(props.unitId, me), 'Vous êtes toujours sur la liste d\'attente : réessayez.')
}
</script>

<template>
  <div class="mt-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3.5 text-[14px] leading-[1.55] text-[var(--text-secondary)]" data-testid="waitlist-box">
    <template v-if="waiting && entry">
      <p class="m-0 flex items-center gap-2 text-[15px] font-bold text-[var(--text-primary)]"><BellRing class="h-4 w-4 flex-none text-green-700" :stroke-width="2" aria-hidden="true" />Vous êtes sur la liste d'attente</p>
      <p class="mb-0 mt-1">Inscrit le {{ frDate(entry.created_at, { day: 'numeric', month: 'long' }) }}. Nous vous préviendrons dès que ce logement se libère.</p>
      <button type="button" class="mt-1 min-h-11 font-bold underline disabled:opacity-60" :disabled="busy" @click="leave">{{ busy ? 'Un instant…' : 'Quitter la liste' }}</button>
    </template>
    <template v-else>
      <p class="m-0">{{ takenUnitLabel(unitStatus) }} Les candidatures sont fermées pour l'instant.</p>
      <CoreButton v-if="state === 'ready' && !own" full-width class="mt-3" :disabled="busy" @click="join">{{ busy ? 'Inscription…' : 'Me prévenir quand il se libère' }}</CoreButton>
    </template>
    <p v-if="error" class="mb-0 mt-2 font-semibold text-danger-fg" role="alert">{{ error }}</p>
  </div>
</template>
