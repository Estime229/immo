<script setup lang="ts">
import { MessageCircle } from '@lucide/vue'
import { helpWhatsappHref, type HelpTopic } from '~/utils/contact'

/**
 * « Besoin d'aide ? Écrivez-nous sur WhatsApp » — posé là où l'on bloque le plus : connexion,
 * vérification d'identité, paiement. Le message est déjà écrit (voir HELP_MESSAGES) : il suffit
 * d'appuyer sur « Envoyer ». `compact` : pastille « Aide » pour un en-tête.
 */
const props = withDefaults(defineProps<{ topic: HelpTopic; compact?: boolean }>(), { compact: false })
const href = computed(() => helpWhatsappHref(props.topic))
</script>

<template>
  <a
    v-if="compact"
    :href="href"
    target="_blank"
    rel="noopener"
    class="inline-flex min-h-11 items-center gap-2 rounded-pill border border-[var(--border-default)] bg-white px-4 text-[15px] font-bold text-green-800 transition-colors hover:bg-green-50"
  >
    <MessageCircle class="h-[18px] w-[18px] text-whatsapp" :stroke-width="2.2" aria-hidden="true" />Aide
  </a>
  <a
    v-else
    :href="href"
    target="_blank"
    rel="noopener"
    class="flex min-h-11 items-center justify-center gap-2.5 rounded-md px-3 py-2 text-[15px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-green-50"
  >
    <MessageCircle class="h-5 w-5 flex-none text-whatsapp" :stroke-width="2.2" aria-hidden="true" />
    <span>Besoin d'aide ? <span class="font-bold text-green-800 underline underline-offset-4">Écrivez-nous sur WhatsApp</span></span>
  </a>
</template>
