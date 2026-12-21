<script setup lang="ts">
/**
 * Panneau photo de la connexion : trois photos qui défilent, la marque et la promesse sur la caution.
 * Pleine taille à gauche de la page /connexion ; en miniature (`compact`) à gauche de la fenêtre de
 * connexion, où la marque n'est pas un lien (quitter la page laisserait la fenêtre ouverte).
 * L'affichage (masqué sur mobile) est réglé par le parent.
 */
const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const NuxtLink = resolveComponent('NuxtLink')
const HERO_IMAGES = ['/images/hero/hero-1.jpg', '/images/hero/hero-2.jpg', '/images/hero/hero-3.jpg']
const heroIndex = ref(0)
let heroTimer: ReturnType<typeof setInterval> | null = null

function startHeroTimer() {
  heroTimer = setInterval(() => { heroIndex.value = (heroIndex.value + 1) % HERO_IMAGES.length }, 5000)
}
function setHero(i: number) {
  heroIndex.value = i
  if (heroTimer) clearInterval(heroTimer)
  startHeroTimer()
}
onMounted(startHeroTimer)
onUnmounted(() => {
  if (heroTimer) clearInterval(heroTimer)
})

const brand = computed(() => (props.compact ? { is: 'div' } : { is: NuxtLink, to: '/' }))
</script>

<template>
  <div class="relative h-full overflow-hidden bg-green-900">
    <div
      v-for="(src, i) in HERO_IMAGES"
      :key="src"
      class="absolute inset-0 bg-cover bg-center transition-opacity duration-700 ease-out"
      :style="{ backgroundImage: `url(${src})`, opacity: i === heroIndex ? 1 : 0 }"
    />
    <div class="absolute inset-0 bg-[image:linear-gradient(180deg,rgba(18,60,41,.15)_35%,rgba(18,60,41,.82)_100%)]" />

    <component
      :is="brand.is"
      :to="brand.to"
      class="absolute z-10 flex items-center"
      :class="compact ? 'left-7 top-6 gap-2' : 'left-11 top-9 gap-2.5'"
    >
      <img src="/images/logo.png" alt="Ekaaro" :class="compact ? 'h-7 w-7 rounded-[8px]' : 'h-8 w-8 rounded-[9px]'" width="32" height="32">
      <span class="font-display font-extrabold tracking-[-.025em] text-white" :class="compact ? 'text-[19px]' : 'text-[22px]'">ekaaro</span>
    </component>

    <div class="absolute inset-x-0 bottom-0 z-10" :class="compact ? 'p-7' : 'p-11'">
      <p
        class="m-0 font-display font-bold tracking-[-.03em] text-white"
        :class="compact ? 'text-[24px] leading-[1.15]' : 'max-w-[440px] text-[34px] leading-[1.12]'"
      >
        La caution du locataire ne dort jamais chez le propriétaire.
      </p>
      <p class="mb-0 text-white/[.82]" :class="compact ? 'mt-2.5 text-[14px] leading-[1.5]' : 'mt-3.5 max-w-[400px] text-[16px]'">
        Elle est versée à Ekaaro, pas au propriétaire, et Ekaaro la garde pendant tout le bail.
      </p>
    </div>

    <div class="absolute z-10 flex gap-1.5" :class="compact ? 'right-7 top-[34px]' : 'bottom-11 right-11'">
      <button
        v-for="(src, i) in HERO_IMAGES"
        :key="src"
        type="button"
        :aria-label="`Photo ${i + 1} sur ${HERO_IMAGES.length}`"
        :aria-pressed="i === heroIndex"
        class="h-1.5 rounded-pill transition-[width,background-color]"
        :class="i === heroIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/45'"
        @click="setHero(i)"
      />
    </div>
  </div>
</template>
