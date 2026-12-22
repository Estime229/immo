<script setup lang="ts">
/**
 * Export comptable du propriétaire (`GET /pdf/accounting`) : le rapport du mois à remettre
 * à son comptable, en aperçu, CSV, journal SYSCOHADA ou PDF. La logique est partagée avec
 * l'admin (useAccountingExport) ; cette page n'ajoute que la présentation de l'espace pro
 * et le choix du compte de produit des écritures SYSCOHADA (`revenue_account`).
 */
import type { Component } from 'vue'
import { BookOpen, Download, ExternalLink, Eye, FileSpreadsheet, FileText, LoaderCircle } from '@lucide/vue'
import type { AccountingFormat } from '~/composables/usePdf'
import { ACCOUNTING_ACTION_LABEL, ACCOUNTING_FORMATS, accountingFilename, REVENUE_ACCOUNTS } from '~/utils/accountingExport'

definePageMeta({ layout: 'pro' })

const { maxMonth, month, format, revenueAccount, busy, error, html, note, monthLabel, pdfReady, pdfFile, run, openHtmlInTab } = useAccountingExport()

const FORMAT_LOOK: Record<AccountingFormat, { icon: Component; tone: string }> = {
  html: { icon: Eye, tone: 'bg-tile-green text-tile-green-ink' },
  csv: { icon: FileSpreadsheet, tone: 'bg-tile-sky text-tile-sky-ink' },
  syscohada: { icon: BookOpen, tone: 'bg-tile-clay text-tile-clay-ink' },
  pdf: { icon: FileText, tone: 'bg-tile-sun text-tile-sun-ink' }
}
const formats = ACCOUNTING_FORMATS.map(f => ({ ...f, ...FORMAT_LOOK[f.value] }))
const pdfFilename = computed(() => accountingFilename('pdf', month.value))
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <ProRevenueChart class="mb-7" />
    <h2 class="mb-1.5 mt-0 text-[18px] font-bold">Rapport pour votre comptable</h2>
    <p class="mb-4.5 mt-0 max-w-[720px] text-[15px] leading-[1.55] text-[var(--text-muted)]">
      Loyers payés et impayés, avec le total perçu, le total impayé et le taux d'encaissement.
    </p>

    <div class="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section class="min-w-0 rounded-card bg-white p-5 shadow-soft sm:p-6">
        <div class="flex flex-col gap-5">
          <label class="block w-fit">
            <span class="mb-2 block text-[14px] font-bold">Mois</span>
            <input
              v-model="month"
              type="month"
              :max="maxMonth"
              class="h-[46px] rounded-pill border border-[var(--border-default)] bg-white px-4 font-mono text-[16px] text-sand-900 outline-none focus:border-green-600"
            >
          </label>

          <fieldset class="m-0 min-w-0 border-0 p-0">
            <legend class="mb-2 p-0 text-[14px] font-bold">Format</legend>
            <div class="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              <button
                v-for="f in formats"
                :key="f.value"
                type="button"
                :aria-pressed="format === f.value"
                class="flex flex-col items-start gap-2.5 rounded-2xl bg-white p-3.5 text-left shadow-soft transition-[box-shadow]"
                :class="format === f.value ? 'ring-2 ring-green-600' : 'hover:shadow-lift'"
                @click="format = f.value"
              >
                <span class="grid h-9 w-9 place-items-center rounded-xl" :class="f.tone"><component :is="f.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" /></span>
                <span>
                  <span class="block text-[15px] font-bold" :class="format === f.value ? 'text-green-900' : 'text-sand-900'">{{ f.label }}</span>
                  <span class="mt-0.5 block text-[13px] leading-[1.4] text-[var(--text-muted)]">{{ f.hint }}</span>
                </span>
              </button>
            </div>
          </fieldset>

          <fieldset v-if="format === 'syscohada'" class="m-0 min-w-0 border-0 p-0">
            <legend class="mb-2 p-0 text-[14px] font-bold">Compte de produit des loyers</legend>
            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label
                v-for="a in REVENUE_ACCOUNTS"
                :key="a.value"
                class="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-3.5 shadow-soft"
                :class="revenueAccount === a.value ? 'ring-2 ring-green-600' : ''"
              >
                <input v-model="revenueAccount" type="radio" name="revenue-account" :value="a.value" class="mt-1 h-4 w-4 accent-green-700">
                <span>
                  <span class="block font-mono text-[15px] font-bold text-sand-900">{{ a.label }}</span>
                  <span class="mt-0.5 block text-[13px] leading-[1.4] text-[var(--text-muted)]">{{ a.hint }}</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div class="flex flex-wrap items-center gap-3">
            <CoreButton pill class="inline-flex items-center gap-2" :disabled="!month || busy" @click="run">
              <LoaderCircle v-if="busy" class="h-4 w-4 animate-spin" :stroke-width="2" />
              <Download v-else-if="format === 'csv' || format === 'syscohada'" class="h-4 w-4" :stroke-width="2" />
              <component :is="FORMAT_LOOK[format].icon" v-else class="h-4 w-4" :stroke-width="2" />
              {{ ACCOUNTING_ACTION_LABEL[format] }}
            </CoreButton>
            <p v-if="busy && format === 'pdf'" class="m-0 text-[14px] text-[var(--text-muted)]">Génération du PDF en cours, jusqu'à 20 secondes…</p>
          </div>

          <FeedbackAlertBanner v-if="error" tone="danger">{{ error }}</FeedbackAlertBanner>
          <p
            v-if="note"
            class="m-0 rounded-2xl px-4 py-3 text-[14px] font-semibold"
            :class="html && format === 'pdf' ? 'bg-tile-sun text-tile-sun-ink' : 'bg-tile-green text-tile-green-ink'"
          >
            {{ note }}
          </p>

          <div v-if="pdfReady" class="flex flex-wrap gap-2">
            <a :href="pdfFile.objectUrl.value ?? undefined" :download="pdfFilename" class="inline-flex h-10 items-center gap-1.5 rounded-pill bg-green-700 px-4.5 text-[14px] font-bold text-white hover:bg-green-800">
              <Download class="h-4 w-4" :stroke-width="2" /> Télécharger le PDF
            </a>
            <a :href="pdfFile.objectUrl.value ?? undefined" target="_blank" rel="noopener" class="inline-flex h-10 items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-4.5 text-[14px] font-bold text-sand-900 hover:bg-sand-50">
              <ExternalLink class="h-4 w-4" :stroke-width="2" /> Ouvrir
            </a>
          </div>

          <div v-if="html">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p class="m-0 text-[15px] font-bold">Rapport de {{ monthLabel }}</p>
              <button type="button" class="inline-flex items-center gap-1.5 text-[14px] font-bold text-green-700" @click="openHtmlInTab">
                <ExternalLink class="h-4 w-4" :stroke-width="2" /> Ouvrir dans un onglet pour l'imprimer
              </button>
            </div>
            <!-- HTML du serveur isolé dans un cadre sans script : il ne peut ni lire la page ni agir dessus. -->
            <iframe :srcdoc="html" sandbox="" title="Aperçu du rapport comptable" class="h-[70vh] w-full rounded-2xl border border-[var(--border-subtle)] bg-white" />
          </div>
        </div>
      </section>

      <aside class="self-start rounded-card bg-tile-sand p-5 sm:p-6">
        <h2 class="m-0 text-[16px] font-extrabold text-tile-sand-ink">Quel format pour mon comptable ?</h2>
        <dl class="mb-0 mt-3.5 flex flex-col gap-3 text-[14px] leading-[1.5]">
          <div>
            <dt class="font-bold text-sand-900">Aperçu</dt>
            <dd class="m-0 text-[var(--text-secondary)]">Pour relire le mois avant de l'envoyer.</dd>
          </div>
          <div>
            <dt class="font-bold text-sand-900">CSV</dt>
            <dd class="m-0 text-[var(--text-secondary)]">À ouvrir dans Excel ou LibreOffice.</dd>
          </div>
          <div>
            <dt class="font-bold text-sand-900">SYSCOHADA</dt>
            <dd class="m-0 text-[var(--text-secondary)]">Le journal des écritures, au plan comptable OHADA : la vente à l'échéance (411 / compte de produit), puis l'encaissement au paiement (521 / 411).</dd>
          </div>
          <div>
            <dt class="font-bold text-sand-900">PDF</dt>
            <dd class="m-0 text-[var(--text-secondary)]">À archiver ou à envoyer tel quel.</dd>
          </div>
        </dl>
      </aside>
    </div>
  </div>
</template>
