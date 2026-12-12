<script setup lang="ts">
import { ArrowRight, MessageCircle } from '@lucide/vue'
import { helpWhatsappHref } from '~/utils/contact'

/** En tête de la page Aide de chaque espace : écrire à Ekaaro sur WhatsApp, ou lire les questions fréquentes. */
const href = helpWhatsappHref('question')
</script>

<template>
  <section class="rounded-2xl border border-green-200 bg-green-50 p-5.5">
    <h2 class="m-0 text-[18px] font-bold text-green-900">Une question ?</h2>
    <p class="mb-0 mt-1 text-[15px] text-[var(--text-secondary)]">Écrivez-nous sur WhatsApp : le message est déjà prêt, il suffit de l'envoyer.</p>
    <div class="mt-4 flex flex-wrap gap-2.5">
      <a :href="href" target="_blank" rel="noopener" class="inline-flex min-h-12 items-center gap-2 rounded-pill bg-[image:var(--action-primary)] px-5 text-[15px] font-bold text-white shadow-action">
        <MessageCircle class="h-5 w-5" :stroke-width="2.2" aria-hidden="true" />Écrire sur WhatsApp
      </a>
      <NuxtLink to="/faq" class="inline-flex min-h-12 items-center gap-1.5 rounded-pill border border-[var(--border-default)] bg-white px-5 text-[15px] font-bold text-[var(--text-secondary)]">
        Questions fréquentes<ArrowRight class="h-4 w-4" :stroke-width="1.9" aria-hidden="true" />
      </NuxtLink>
    </div>
  </section>
</template>
