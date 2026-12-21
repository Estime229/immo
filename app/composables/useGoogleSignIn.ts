import { FIREBASE_SDK_URL, googleSignInAvailable, type FirebaseWebConfig } from '~/utils/googleSignIn'

/**
 * Bouton « Continuer avec Google » : ouvre la fenêtre Google, puis renvoie le jeton d'identité
 * Firebase que `POST /auth/google` attend (voir utils/googleSignIn.ts).
 *
 * Le SDK Firebase est chargé depuis son CDN officiel, au premier toucher du bouton : aucune
 * dépendance npm, et rien n'est téléchargé pour ceux qui se connectent par email.
 */
export function useGoogleSignIn() {
  const pub = useRuntimeConfig().public
  const config: FirebaseWebConfig = {
    apiKey: String(pub.firebaseApiKey ?? ''),
    authDomain: String(pub.firebaseAuthDomain ?? ''),
    projectId: String(pub.firebaseProjectId ?? '')
  }
  const available = googleSignInAvailable(config)

  async function signIn(): Promise<{ token: string; email: string | null; displayName: string | null }> {
    const appSdk = await import(/* @vite-ignore */ `${FIREBASE_SDK_URL}/firebase-app.js`)
    const authSdk = await import(/* @vite-ignore */ `${FIREBASE_SDK_URL}/firebase-auth.js`)
    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config)
    const result = await authSdk.signInWithPopup(authSdk.getAuth(app), new authSdk.GoogleAuthProvider())
    return { token: await result.user.getIdToken(), email: result.user.email ?? null, displayName: result.user.displayName ?? null }
  }

  return { available, signIn }
}
