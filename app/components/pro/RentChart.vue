<script setup lang="ts">
import { axisLabel, monthLabel, niceTicks, type MonthTotals } from '~/utils/rentLedger'

/**
 * Loyers reçus et en retard, mois par mois. Survol, appui ou tabulation sur un mois : ses montants.
 * « Tableau » donne les mêmes chiffres. Les deux couleurs restent distinctes en cas de daltonisme.
 */
const props = defineProps<{ months: MonthTotals[] }>()

const view = ref('chart')
const active = ref<number | null>(null)
const top = computed(() => Math.max(0, ...props.months.map(m => m.received + m.overdue)))
const ticks = computed(() => niceTicks(top.value))
const scale = computed(() => ticks.value.at(-1) || 1)
const height = (n: number) => `${(n / scale.value) * 100}%`
/** L'infobulle reste dans la carte : alignée à gauche au début, à droite à la fin. */
const tipSide = (i: number) => (i < props.months.length / 3 ? 'left-0' : i >= (props.months.length * 2) / 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')
const RECEIVED = 'bg-[#17724a]'
const OVERDUE = 'bg-[#d97b3f]'
</script>

<template>
  <section class="min-w-0 rounded-card bg-white p-5 shadow-soft sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h2 class="m-0 text-[17px] font-bold">Mois par mois</h2>
      <FormsSegmentedControl v-model="view" size="sm" role="group" aria-label="Affichage" :options="[{ value: 'chart', label: 'Graphique' }, { value: 'table', label: 'Tableau' }]" />
    </div>

    <template v-if="view === 'chart'">
      <ul class="mb-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[14px] text-[var(--text-secondary)]">
        <li class="flex items-center gap-2"><span class="h-3 w-3 rounded-[3px]" :class="RECEIVED" aria-hidden="true" />Reçus</li>
        <li class="flex items-center gap-2"><span class="h-3 w-3 rounded-[3px]" :class="OVERDUE" aria-hidden="true" />En retard</li>
      </ul>
      <div class="mt-5 flex gap-2.5" @pointerleave="active = null">
        <!-- Échelle -->
        <div class="flex h-[200px] flex-none flex-col-reverse justify-between text-right text-[12px] leading-none text-[var(--text-muted)]" aria-hidden="true">
          <span v-for="t in ticks" :key="t" class="-my-1.5">{{ axisLabel(t, scale) }}</span>
        </div>
        <div class="relative min-w-0 flex-1">
          <div class="pointer-events-none absolute inset-x-0 top-0 flex h-[200px] flex-col-reverse justify-between" aria-hidden="true">
            <span v-for="t in ticks" :key="t" class="-my-px h-px" :class="t ? 'bg-sand-200' : 'bg-sand-400'" />
          </div>
          <ul class="relative m-0 flex list-none p-0">
            <li v-for="(m, i) in months" :key="m.month" class="relative min-w-0 flex-1">
              <button
                type="button"
                class="block w-full rounded-md focus-visible:outline-2 focus-visible:outline-green-600"
                :class="active === i ? 'bg-sand-100/70' : ''"
                :aria-label="`${monthLabel(m.month, 'long')} : ${formatFcfa(m.received)} reçus, ${formatFcfa(m.overdue)} en retard`"
                @pointerenter="active = i"
                @focus="active = i"
                @blur="active = null"
                @click="active = i"
              >
                <span class="mx-auto flex h-[200px] w-[62%] max-w-6 flex-col justify-end gap-0.5">
                  <span v-if="m.overdue" class="block min-h-[3px] rounded-t" :class="OVERDUE" :style="{ height: height(m.overdue) }" />
                  <span v-if="m.received" class="block min-h-[3px]" :class="[RECEIVED, m.overdue ? '' : 'rounded-t']" :style="{ height: height(m.received) }" />
                </span>
                <!-- Douze mois sur un téléphone : un sur deux est nommé. -->
                <span class="mt-2 block text-[12px] leading-tight text-[var(--text-muted)]" :class="months.length > 7 && i % 2 !== (months.length - 1) % 2 ? 'max-sm:invisible' : ''"><span class="whitespace-nowrap max-sm:-mx-3">{{ monthLabel(m.month) }}</span></span>
              </button>
              <div v-if="active === i" class="pointer-events-none absolute -top-2 z-10 w-max -translate-y-full rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 shadow-panel" :class="tipSide(i)">
                <p class="m-0 text-[13px] text-[var(--text-muted)] first-letter:uppercase">{{ monthLabel(m.month, 'long') }}</p>
                <p class="mb-0 mt-1 flex items-center gap-2 text-[14px]"><span class="h-[3px] w-3 rounded-full" :class="RECEIVED" aria-hidden="true" /><strong>{{ formatFcfaShort(m.received) }}</strong> reçus</p>
                <p class="mb-0 mt-0.5 flex items-center gap-2 text-[14px]"><span class="h-[3px] w-3 rounded-full" :class="OVERDUE" aria-hidden="true" /><strong>{{ formatFcfaShort(m.overdue) }}</strong> en retard</p>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <table v-else class="mt-3 w-full border-collapse text-[15px]">
      <thead>
        <tr class="text-[14px] text-[var(--text-muted)]">
          <th scope="col" class="py-2 text-left font-normal">Mois</th>
          <th scope="col" class="py-2 text-right font-normal">Reçus</th>
          <th scope="col" class="py-2 text-right font-normal">En retard</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in [...months].reverse()" :key="m.month" class="border-t border-sand-200">
          <th scope="row" class="py-2.5 pr-2 text-left font-bold first-letter:uppercase"><span class="inline-block first-letter:uppercase">{{ monthLabel(m.month, 'long') }}</span></th>
          <td class="whitespace-nowrap py-2.5 text-right tabular-nums">{{ formatFcfaShort(m.received) }}</td>
          <td class="whitespace-nowrap py-2.5 pl-3 text-right tabular-nums">{{ m.overdue ? formatFcfaShort(m.overdue) : '—' }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
