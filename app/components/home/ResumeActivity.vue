<script setup lang="ts">
import { ArrowRight, CalendarClock, ImageOff, MapPin, Search } from '@lucide/vue'
import { findLateLeaseInvoice, findUpcomingLeaseInvoice } from '~/utils/tenantDashboard'
import { recentListingLink } from '~/utils/recentActivity'
import { displayName } from '~/utils/displayName'
import { frDate } from '~/utils/dates'

/**
 * « Reprendre où vous en étiez » en tête de l'accueil, pour un utilisateur connecté (audit Airbnb F7) :
 * le loyer à payer (en retard, ou dû sous 7 jours), la dernière recherche et les derniers logements
 * ouverts. Lu sur l'appareil après le montage (rien au rendu serveur) ; sans rien à reprendre, le
 * bloc ne s'affiche pas.
 */
const user = useAuthUser()
const recent = useRecentActivity()
const leasesBlock = useTenantLeases()

const mounted = ref(false)
onMounted(() => {
  recent.load()
  mounted.value = true
  // Le loyer ne concerne que l'espace locataire : pas d'appel aux baux pour un compte pro ou artisan.
  if (user.value?.role === 'tenant') void leasesBlock.ensureLoaded()
})
/** Connexion ou changement de compte sans recharger la page : on relit le bon stockage. */
watch(() => user.value?.id, () => { if (mounted.value) recent.load() })

const isTenant = computed(() => user.value?.role === 'tenant')
const late = computed(() => (isTenant.value ? findLateLeaseInvoice(leasesBlock.leases.value) : null))
const upcoming = computed(() => (isTenant.value && !late.value ? findUpcomingLeaseInvoice(leasesBlock.leases.value) : null))
const rent = computed(() => late.value ?? upcoming.value)
/** Même parcours que le tableau de bord : l'écran du bail ouvre le paiement de cette échéance (`?pay=`). */
function pay() {
  const info = rent.value
  navigateTo(info ? `/locataire/bail?lease=${info.lease.id}&pay=${info.invoice.id}` : '/locataire/bail')
}
function formatDate(iso: string) {
  return frDate(iso.length === 10 ? `${iso}T12:00:00` : iso, { day: 'numeric', month: 'long' })
}

const search = computed(() => recent.data.value.search)
const listings = computed(() => recent.data.value.listings)
const hasHistory = computed(() => !!search.value || listings.value.length > 0)
const visible = computed(() => mounted.value && !!user.value && (hasHistory.value || !!rent.value))
const greeting = computed(() => (user.value?.first_name?.trim() ? `Bon retour, ${user.value.first_name.trim()}` : 'Bon retour'))

const SUFFIX = { nuit: '/ nuit', mois: '/ mois' } as const
</script>

<template>
  <section v-if="visible" class="mx-auto w-full max-w-[1240px] px-[26px] pt-8 md:pt-11" aria-labelledby="resume-title">
    <div class="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="resume-title" class="m-0 font-display text-title-2 font-bold tracking-title-2">{{ greeting }}</h2>
      <button v-if="hasHistory" type="button" class="min-h-[40px] text-[14px] font-bold text-[var(--text-muted)] underline underline-offset-[3px]" @click="recent.clear()">Effacer l'historique</button>
    </div>

    <div v-if="rent || search" class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <!-- Loyer : le retard d'abord, sinon l'échéance des 7 prochains jours -->
      <div
        v-if="rent"
        class="flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-2xl border bg-white p-4"
        :class="late ? 'border-danger-border' : 'border-[var(--border-subtle)]'"
      >
        <span class="grid h-11 w-11 flex-none place-items-center rounded-md" :class="late ? 'bg-danger-bg text-danger-fg' : 'bg-warn-bg text-warn-fg'"><CalendarClock class="h-5 w-5" :stroke-width="1.9" /></span>
        <div class="min-w-0 flex-1">
          <p class="m-0 text-[15px] font-bold leading-snug">
            <template v-if="late">Loyer en retard : <span class="whitespace-nowrap font-mono">{{ formatFcfaShort(Number(rent.invoice.amount)) }}</span></template>
            <template v-else>Prochain loyer : <span class="whitespace-nowrap font-mono">{{ formatFcfaShort(Number(rent.invoice.amount)) }}</span>, le <span class="whitespace-nowrap">{{ formatDate(rent.invoice.due_date) }}</span></template>
          </p>
          <p class="mb-0 mt-0.5 truncate text-[14px] text-[var(--text-muted)]">
            <template v-if="late">Il fallait le payer le {{ formatDate(rent.invoice.due_date) }}.</template>
            <template v-else>{{ [rent.lease.unit?.name, rent.lease.property?.name].filter(Boolean).join(' — ') || 'Votre logement' }}</template>
          </p>
        </div>
        <CoreButton size="sm" :tone="late ? 'danger' : 'primary'" class="w-full sm:w-auto" @click="pay">{{ late ? 'Payer maintenant' : 'Payer' }}</CoreButton>
      </div>

      <!-- Dernière recherche -->
      <NuxtLink
        v-if="search"
        :to="search.path"
        class="group flex items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-white p-4 transition-[border-color,box-shadow] duration-[var(--duration-base)] hover:border-green-600 hover:shadow-card"
      >
        <span class="grid h-11 w-11 flex-none place-items-center rounded-md bg-green-50 text-green-700"><Search class="h-5 w-5" :stroke-width="1.9" /></span>
        <span class="min-w-0 flex-1">
          <span class="block text-[15px] font-bold">Reprendre ma recherche</span>
          <span class="mt-0.5 block truncate text-[14px] text-[var(--text-muted)]">{{ [search.title, search.subtitle].filter(Boolean).join(' · ') }}</span>
        </span>
        <span class="grid h-9 w-9 flex-none place-items-center rounded-pill bg-sand-100 text-[var(--text-secondary)] transition-colors group-hover:bg-green-600 group-hover:text-white"><ArrowRight class="h-4 w-4" :stroke-width="1.9" /></span>
      </NuxtLink>
    </div>

    <!-- Logements ouverts récemment -->
    <div v-if="listings.length" :class="rent || search ? 'mt-6' : ''">
      <h3 class="mb-3 mt-0 text-[17px] font-bold">Vus récemment</h3>
      <div class="flex gap-3.5 overflow-x-auto pb-1" style="scrollbar-width: none">
        <NuxtLink
          v-for="l in listings"
          :key="`${l.propertyId}-${l.unitId}`"
          :to="recentListingLink(l)"
          class="group w-[176px] flex-none overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white transition-shadow hover:shadow-card"
        >
          <span class="relative block aspect-[4/3] bg-sand-100">
            <img v-if="l.photoUrl" :src="l.photoUrl" :alt="displayName(l.title)" class="h-full w-full object-cover" loading="lazy">
            <span v-else class="grid h-full w-full place-items-center text-[var(--text-faint)]"><ImageOff class="h-6 w-6" :stroke-width="1.6" /></span>
          </span>
          <span class="block p-3">
            <span class="block truncate text-[15px] font-bold">{{ displayName(l.title) }}</span>
            <span v-if="l.place" class="mt-0.5 flex items-center gap-1 truncate text-[13px] text-[var(--text-muted)]"><MapPin class="h-3 w-3 flex-none" :stroke-width="1.9" /><span class="truncate">{{ l.place }}</span></span>
            <span v-if="l.price" class="mt-1 block font-mono text-[15px] font-bold text-green-900">{{ formatFcfaShort(l.price) }}<span v-if="l.mode" class="font-body text-[13px] font-semibold text-[var(--text-faint)]">&nbsp;{{ SUFFIX[l.mode] }}</span></span>
          </span>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
