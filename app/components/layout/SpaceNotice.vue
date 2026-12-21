<script setup lang="ts">
import { ArrowLeftRight, X } from '@lucide/vue'

/**
 * Message court après une bascule automatique de rôle : un lien de notification ou d'e-mail vers
 * l'autre espace change le rôle actif sans rien demander (middleware/auth.global.ts). Sans ce
 * message, on se retrouvait dans l'autre espace sans savoir pourquoi. Il s'efface seul après
 * quelques secondes. Monté par les layouts locataire et pro.
 */
const notice = useSpaceNotice()
const DURATION_MS = 4500
let timer: ReturnType<typeof setTimeout> | null = null

function dismiss() {
  if (timer) clearTimeout(timer)
  timer = null
  notice.value = null
}

onMounted(() => {
  watch(notice, (text) => {
    if (timer) clearTimeout(timer)
    timer = text ? setTimeout(dismiss, DURATION_MS) : null
  }, { immediate: true })
})
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<template>
  <!-- Au-dessus de la barre d'onglets mobile (z-30) et du bandeau des cookies (z-[60], même endroit sur
  mobile, à la première visite), sous les modales (z-[90]). -->
  <div class="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-tabbar-space)+.75rem)] z-[65] flex justify-center px-4 lg:bottom-6 lg:pl-[264px]" role="status" aria-live="polite">
    <Transition enter-active-class="transition duration-300 ease-[var(--ease-standard)]" enter-from-class="translate-y-3 opacity-0" leave-active-class="transition duration-200" leave-to-class="opacity-0">
      <div v-if="notice" class="pointer-events-auto flex max-w-full items-center gap-3 rounded-pill bg-green-950 py-2 pl-4 pr-2 text-white shadow-island">
        <ArrowLeftRight class="h-4 w-4 flex-none text-clay-100" :stroke-width="2" aria-hidden="true" />
        <span class="min-w-0 text-[14.5px] font-semibold">{{ notice }}</span>
        <button type="button" class="grid h-8 w-8 flex-none place-items-center rounded-pill text-white/70 transition-colors hover:bg-white/10 hover:text-white" aria-label="Fermer le message" @click="dismiss">
          <X class="h-4 w-4" :stroke-width="2" />
        </button>
      </div>
    </Transition>
  </div>
</template>
