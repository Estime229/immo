import { createResolver } from '@nuxt/kit'
import tailwindcss from '@tailwindcss/vite'

const { resolve } = createResolver(import.meta.url)

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: [resolve('./app/assets/css/main.css')],
  // Préserve le contexte Nuxt (useState/useCookie…) à travers les await imbriqués en SSR :
  // requis par les composables admin (middleware → ensureSession → ensureLevelsLoaded → apiFetch).
  experimental: { asyncContext: true },
  runtimeConfig: {
    // Serveur uniquement — jamais exposé au navigateur. Le backend ne renvoie pas
    // d'en-têtes CORS pour l'origine du front (vérifié le 2026-09-17 : un appel
    // direct depuis le navigateur est bloqué). Toutes les requêtes passent donc par
    // server/api/proxy/[...path].ts, qui tourne côté serveur Nuxt (pas de CORS entre
    // deux serveurs) et ne connaît, lui, que cette URL.
    // Surchargeable en local via NUXT_API_BASE=http://localhost:3000/v1/api
    apiBase: 'https://jorgo-immo-dev-api.duckdns.org/v1/api',
    public: {
      // Chemin relatif appelé par le navigateur — même origine, donc pas de CORS.
      apiProxyBase: '/api/proxy',
      // Liens des applications mobiles, affichés par la bannière « Téléchargez
      // l'application » (LayoutAppDownloadBanner). Vides tant que les apps ne
      // sont pas publiées : la bannière affiche alors « Bientôt » sans lien.
      // Surchargeables via NUXT_PUBLIC_APP_STORE_URL / NUXT_PUBLIC_PLAY_STORE_URL.
      appStoreUrl: '',
      playStoreUrl: '',
      // Interrupteur V1 de l'espace pro (décision produit) : Artisans est masquée
      // du menu tant qu'il vaut false. La page reste joignable par son URL.
      // (Mandats est masquée dans tous les cas : utils/proNav.ts.) Réaffichage : NUXT_PUBLIC_PRO_ADVANCED=true.
      proAdvanced: false,
      // Connexion avec Google (utils/googleSignIn.ts) : configuration web du projet Firebase de
      // l'API, publique par nature. Tant qu'elle est vide, le bouton « Continuer avec Google »
      // reste masqué (BACKEND-ISSUES #111). Via NUXT_PUBLIC_FIREBASE_API_KEY,
      // NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN et NUXT_PUBLIC_FIREBASE_PROJECT_ID.
      firebaseApiKey: '',
      firebaseAuthDomain: '',
      firebaseProjectId: ''
    }
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: { include: ['@lucide/vue'] }
  }
})
