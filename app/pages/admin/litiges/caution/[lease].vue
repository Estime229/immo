<script setup lang="ts">
import type { Deposit } from '~/types/deposit'
import type { InventoryDetail } from '~/types/tenant'
import { depositDay, depositPersonName, depositPlace } from '~/utils/deposit'
import { exitDamages, INVENTORY_STATUS_LABEL, itemStateLabel, pickInventory } from '~/utils/inventories'

/**
 * Un désaccord sur une caution, à trancher : la demande et la réponse, puis ce qui a changé entre les
 * deux états des lieux. La décision s'ouvre dans une fenêtre.
 */
definePageMeta({ layout: 'admin', middleware: 'require-admin', requiredPermission: 'manage:leases' })

const leaseId = String(useRoute().params.lease)
const depositsApi = useDepositsApi()
const inventoriesApi = useInventoriesApi()
const photos = useInventoryPhotos()
const { refresh: refreshCounts } = useAdminCounts()

const deposit = ref<Deposit | null>(null)
const state = ref<'loading' | 'error' | 'ready'>('loading')
const inventories = ref<InventoryDetail[]>([])
const inventoriesFailed = ref(false)

async function load() {
  state.value = 'loading'
  try {
    deposit.value = await depositsApi.fetchByLease(leaseId)
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}
async function loadInventories() {
  inventoriesFailed.value = false
  try {
    inventories.value = await inventoriesApi.fetchByLease(leaseId)
  } catch {
    inventoriesFailed.value = true
  }
}
onMounted(() => { load(); loadInventories() })

const entry = computed(() => pickInventory(inventories.value, 'entry'))
const exit = computed(() => pickInventory(inventories.value, 'exit'))
const damages = computed(() => (entry.value && exit.value ? exitDamages(exit.value.rooms, entry.value.rooms) : []))
const inventoryRows = computed(() => [{ label: 'Entrée', inv: entry.value }, { label: 'Sortie', inv: exit.value }])
const people = computed(() => [
  { role: 'Locataire', person: deposit.value?.tenant },
  { role: 'Propriétaire', person: deposit.value?.landlord }
])
const disputed = computed(() => deposit.value?.status === 'disputed')
const title = computed(() => (deposit.value?.claim ? `${formatFcfa(deposit.value.claim.amount)} demandés sur la caution` : 'Caution'))
const hint = computed(() => {
  if (disputed.value) return deposit.value?.claim?.tenant_response ? 'Le locataire a refusé la retenue : à vous de décider.' : "Le locataire n'a pas répondu à temps : à vous de décider."
  return deposit.value?.status === 'settled' ? `Réglée le ${depositDay(deposit.value.settled_at)}.` : "Rien à décider pour l'instant."
})

const deciding = ref(false)
const flash = ref('')
function onDecided(d: Deposit) {
  deposit.value = d
  deciding.value = false
  flash.value = "Décision enregistrée : l'argent est versé et les deux parties sont prévenues."
  refreshCounts()
}
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <NuxtLink to="/admin/litiges" class="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-muted)] hover:text-green-700">← Litiges</NuxtLink>

    <DataSkeletonCard v-if="state === 'loading'" :height="220" :lines="1" />
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger cette caution pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>
    <p v-else-if="!deposit" class="rounded-md border border-dashed border-[var(--border-default)] bg-white px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">Aucune caution à rendre pour ce bail.</p>

    <template v-else>
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>
      <DataColumns>
        <DataItemHead :title="title" :subtitle="depositPlace(deposit)" :hint="hint">
          <template v-if="disputed" #actions><CoreButton class="max-sm:flex-1" @click="deciding = true">Décider</CoreButton></template>
        </DataItemHead>
        <DepositDetails :deposit="deposit" side="admin" />

        <template #side>
          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 text-[18px] font-bold">États des lieux</h2>
            <p v-if="inventoriesFailed" class="mb-0 mt-2 text-[14px] font-semibold text-danger-fg" role="alert">Ils ne peuvent pas s'afficher pour le moment. <button type="button" class="font-bold underline" @click="loadInventories">Réessayer</button></p>
            <template v-else>
              <div v-for="r in inventoryRows" :key="r.label" class="flex min-h-12 items-center justify-between gap-3 border-b border-sand-200 py-2 last:border-b-0">
                <span class="text-[15px]"><b>{{ r.label }}</b><span v-if="r.inv?.signed_at" class="text-[var(--text-muted)]"> · {{ depositDay(r.inv.signed_at) }}</span></span>
                <CoreBadge :tone="r.inv?.status === 'signed' ? 'ok' : r.inv ? 'warn' : 'neutral'">{{ r.inv ? INVENTORY_STATUS_LABEL[r.inv.status] : 'Non fait' }}</CoreBadge>
              </div>
              <template v-if="entry && exit">
                <h3 class="mb-0 mt-4 text-[15px] font-bold">Changé entre l'entrée et la sortie</h3>
                <p v-if="!damages.length" class="mb-0 mt-1 text-[15px] text-[var(--text-muted)]">Rien : tout est noté dans le même état.</p>
                <div v-for="d in damages" :key="`${d.origin.ri}-${d.origin.ii}`" class="border-b border-sand-200 py-3 last:border-b-0 last:pb-0">
                  <p class="m-0 text-[15px] font-semibold [overflow-wrap:anywhere]">{{ d.room }} · {{ d.item }}</p>
                  <p class="mb-0 mt-0.5 text-[14px] text-[var(--text-muted)]">{{ itemStateLabel(d.from) }} → {{ itemStateLabel(d.to) }}</p>
                  <p v-if="d.comment" class="mb-0 mt-0.5 text-[14px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{{ d.comment }}</p>
                  <EdlPhotoStrip v-if="d.photo_count" :api="photos" :inventory-id="exit.id" :origin="d.origin" :existing="Array.from({ length: d.photo_count }, (_, k) => k)" />
                </div>
              </template>
              <p v-else class="mb-0 mt-3 text-[15px] text-[var(--text-muted)]">Il en manque un : aucune comparaison possible.</p>
            </template>
          </section>

          <section class="rounded-card bg-white p-4.5 shadow-soft sm:p-5.5">
            <h2 class="m-0 mb-1 text-[18px] font-bold">Parties</h2>
            <div v-for="p in people" :key="p.role" class="flex min-h-14 items-center gap-3 border-b border-sand-200 py-2.5 last:border-b-0">
              <CoreAvatar :name="depositPersonName(p.person, p.role)" :size="38" />
              <span class="min-w-0 flex-1"><span class="block text-[15px] font-bold [overflow-wrap:anywhere]">{{ depositPersonName(p.person, 'Compte sans nom') }}</span><span class="block text-[14px] text-[var(--text-muted)]">{{ p.role }}</span></span>
              <NuxtLink v-if="p.person" :to="`/admin/utilisateurs/${p.person.id}`" class="inline-flex min-h-11 flex-none items-center text-[14px] font-bold text-green-700">Fiche</NuxtLink>
            </div>
          </section>
        </template>
      </DataColumns>
      <AdminDepositDecisionModal v-if="deciding" :deposit="deposit" @close="deciding = false" @sent="onDecided" />
    </template>
  </div>
</template>
