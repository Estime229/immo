<script setup lang="ts">
import { ArrowLeft, Plus, Ticket } from '@lucide/vue'
import type { PropertySearchResult } from '~/types/property'
import type { PromoCodeSummary } from '~/types/landlordBookings'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

definePageMeta({ layout: 'pro' })

const modal = useProModal()
const promoList = useLandlordPromoCodes()
const landlordPropertiesApi = useLandlordPropertiesApi()
onMounted(() => promoList.ensureLoaded())
function fmtFcfa(v: string) { return formatFcfaShort(Number(v)) }

/* ---- Nom du bien ou du logement auquel s'applique le code ---- */
const myProperties = ref<PropertySearchResult[]>([])
onMounted(async () => {
  try {
    const page = await landlordPropertiesApi.fetchMine({ limit: 100 })
    myProperties.value = page.data as PropertySearchResult[]
  } catch {
    myProperties.value = []
  }
})

function scopeLabel(p: PromoCodeSummary) {
  if (p.unit_id) {
    for (const prop of myProperties.value) {
      const u = prop.units.find(x => x.id === p.unit_id)
      if (u) return `${u.name} — ${prop.name}`
    }
    return 'Un logement'
  }
  if (p.property_id) return myProperties.value.find(x => x.id === p.property_id)?.name ?? 'Un bien'
  if (p.landlord_id) return 'Tous vos biens'
  return 'Portée inconnue'
}
function discountLabel(p: PromoCodeSummary) {
  if (!p.referred_discount_type || p.referred_discount_value == null) return null
  return p.referred_discount_type === 'percentage' ? `−${Number(p.referred_discount_value)}\u202f% pour le locataire` : `−${fmtFcfa(p.referred_discount_value)} pour le locataire`
}
function rewardLabel(p: PromoCodeSummary) {
  if (!p.referrer_reward_type || p.referrer_reward_value == null) return null
  return p.referrer_reward_type === 'percentage' ? `+${Number(p.referrer_reward_value)}\u202f% pour le parrain` : `+${fmtFcfa(p.referrer_reward_value)} pour le parrain`
}

/* ---- Activer / désactiver : la désactivation se confirme (le code cesse aussitôt de s'appliquer) ---- */
const togglingId = ref<string | null>(null)
const promoError = ref('')
const promoFlash = ref('')
const confirmPromoId = ref<string | null>(null)
function onPromoToggle(p: PromoCodeSummary, next: boolean) {
  promoFlash.value = ''
  if (!next) confirmPromoId.value = p.id
  else toggleActive(p)
}
async function toggleActive(p: PromoCodeSummary) {
  togglingId.value = p.id
  promoError.value = ''
  try {
    await usePromoCodesApi().update(p.id, { is_active: !p.is_active })
    confirmPromoId.value = null
    promoFlash.value = `Code ${p.code ?? 'auto-appliqué'} ${p.is_active ? 'désactivé : il ne s\'applique plus aux séjours réservés ensuite' : 'réactivé'}.`
    await promoList.reload()
  } catch (e) {
    promoError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'La modification du code a échoué.') : 'La modification du code a échoué.'
  } finally {
    togglingId.value = null
  }
}
</script>

<template>
  <div class="max-w-[920px] animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/pro/reservations" class="mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700">
      <ArrowLeft class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" /> Séjours
    </NuxtLink>

    <div class="mb-4.5 flex flex-wrap items-center gap-3">
      <p class="m-0 min-w-0 flex-1 basis-[280px] text-[15px] text-[var(--text-muted)]">Une réduction pour le locataire, une récompense pour qui partage le code. Un code désactivé ne s'applique plus aux séjours réservés ensuite.</p>
      <CoreButton size="sm" class="inline-flex items-center gap-1.5" @click="modal = 'promo'"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un code</CoreButton>
    </div>

    <p v-if="promoFlash" class="mb-3.5 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">{{ promoFlash }}</p>
    <p v-if="promoError" class="mb-3.5 text-[14px] font-semibold text-danger-fg">{{ promoError }}</p>
    <div v-if="promoList.state.value === 'loading'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 2" :key="i" :height="60" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="promoList.state.value === 'error'" tone="danger">
      Impossible de charger vos codes promo pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="promoList.reload">Réessayer</button>
    </FeedbackAlertBanner>
    <ProEmptyPanel v-else-if="promoList.state.value === 'empty'" :icon="Ticket" title="Aucun code promo" text="Créez un code pour offrir une réduction sur vos séjours : tous vos biens, un bien ou un seul logement.">
      <CoreButton class="inline-flex items-center gap-1.5" @click="modal = 'promo'"><Plus class="h-4 w-4" :stroke-width="1.9" />Créer un code</CoreButton>
    </ProEmptyPanel>
    <section v-else class="rounded-card bg-white shadow-soft px-5.5 py-2">
      <div v-for="p in promoList.items.value" :key="p.id" class="border-b border-sand-200 py-3.5 last:border-b-0">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="min-w-0 flex-1 basis-[200px]">
            <div class="flex flex-wrap items-center gap-2">
              <p class="m-0 text-[15px] font-bold text-green-900" :class="p.code ? 'font-mono' : ''">{{ p.code ?? 'Réduction automatique' }}</p>
              <CoreBadge :tone="p.is_active ? 'ok' : 'neutral'">{{ p.is_active ? 'Actif' : 'Désactivé' }}</CoreBadge>
            </div>
            <p class="mb-0 mt-0.5 text-[13px] text-[var(--text-faint)]">{{ scopeLabel(p) }} · <span class="font-mono">{{ p.uses_count }}</span> utilisation{{ p.uses_count > 1 ? 's' : '' }}<template v-if="p.max_uses"> sur <span class="font-mono">{{ p.max_uses }}</span></template></p>
          </div>
          <p class="m-0 text-[14px] font-semibold">
            <template v-if="discountLabel(p)">{{ discountLabel(p) }}</template>
            <template v-if="discountLabel(p) && rewardLabel(p)"> · </template>
            <template v-if="rewardLabel(p)">{{ rewardLabel(p) }}</template>
          </p>
          <div class="w-[46px] flex-none" :class="togglingId === p.id ? 'pointer-events-none opacity-50' : ''">
            <FormsToggle :model-value="p.is_active" :aria-label="p.is_active ? 'Désactiver le code' : 'Activer le code'" @update:model-value="onPromoToggle(p, $event)" />
          </div>
        </div>
        <CoreInlineConfirm
          v-if="confirmPromoId === p.id"
          class="mt-2.5"
          tone="warning"
          :message="`Désactiver le code ${p.code ?? 'auto-appliqué'} ? Il cesse aussitôt de s'appliquer aux séjours réservés ensuite.`"
          confirm-label="Désactiver"
          :loading="togglingId === p.id"
          @confirm="toggleActive(p)"
          @cancel="confirmPromoId = null"
        />
      </div>
    </section>
  </div>
</template>
