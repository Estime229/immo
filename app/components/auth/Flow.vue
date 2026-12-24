<script setup lang="ts">
import { ArrowLeft, Check, Hammer, House, KeyRound } from '@lucide/vue'
import type { AuthResult, SessionOutcome } from '~/utils/sessionOutcome'
import type { UserRole as SignupRole } from '~/composables/useAuthRole'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { SIGNUP_ROLE_TO_API, apiRoleToSignupRole, needsOnboarding, validateSignup } from '~/utils/onboarding'
import { suggestEmail } from '~/utils/emailSuggest'
import { googleErrorText, splitDisplayName } from '~/utils/googleSignIn'

/**
 * Parcours de connexion et d'inscription, partagé par la page /connexion et la fenêtre de
 * connexion (`AuthModal`) : email, puis mot de passe ou code à 6 chiffres, création du compte
 * (nom et profil), mot de passe oublié. Ce qui suit la connexion (redirection, action reprise
 * sur la page d'origine) appartient à l'appelant, via `finish` : le bouton reste en attente
 * pendant ce temps, et une erreur levée par `finish` s'affiche dans le parcours.
 */

type AuthStep = 'email' | 'password' | 'code' | 'signup' | 'forgot'
/** Ce que représente le code à 6 chiffres affiché à l'étape 'code'. */
type CodeContext = 'login' | 'reset'
/** À l'étape 'forgot', d'où vient la preuve d'identité déjà apportée. */
type ResetMethod = 'otp' | 'recovery'

const props = withDefaults(defineProps<{
  finish: (result: AuthResult) => Promise<void> | void
  /** Profil proposé à la création du compte (« Je cherche un logement » sinon). */
  initialRole?: SignupRole | null
  /** Ce que la connexion permettra, pour compléter « Pour … » : « déposer votre candidature ». */
  reason?: string
  /** Dans une fenêtre : le titre de l'étape va dans l'en-tête de la fenêtre (`state`), pas ici. */
  compact?: boolean
}>(), { initialRole: null, reason: '', compact: false })

const emit = defineEmits<{ state: [value: { step: AuthStep; heading: string }] }>()

const auth = useAuthApi()

onUnmounted(() => {
  if (resendTimer) clearInterval(resendTimer)
})

/** Mêmes classes que `FormsInput` : les champs natifs gardent `autocomplete` (gestionnaires de mots de passe). */
const INPUT_CLASS = 'h-[46px] w-full rounded-md border bg-[var(--surface-input)] px-[15px] text-[16px] text-[var(--text-primary)] outline-none focus:border-green-600'
const LABEL_CLASS = 'mb-[7px] block text-[14px] font-bold'

const step = ref<AuthStep>('email')
const email = ref('')
const emailError = ref(false)
const loading = ref(false)
const authError = ref('')

async function handleOutcome(outcome: SessionOutcome) {
  if (outcome.kind === 'banned') {
    authError.value = outcome.message
    return
  }
  if (outcome.kind === 'pending' || outcome.isNewUser) {
    step.value = 'signup'
    return
  }
  if ((outcome.kind === 'ok' || outcome.kind === 'restricted') && needsOnboarding(outcome.user)) {
    // Inscription commencée puis abandonnée : on la reprend, avec le rôle réel déjà présélectionné.
    role.value = apiRoleToSignupRole(outcome.user.role) ?? role.value
    firstName.value = outcome.user.first_name ?? ''
    lastName.value = outcome.user.last_name ?? ''
    step.value = 'signup'
    return
  }
  if (outcome.kind === 'ok' || outcome.kind === 'restricted') {
    // La suite dépend du rôle réel renvoyé par l'API — jamais du rôle choisi localement à l'étape signup.
    await props.finish({ kind: 'signed-in', user: outcome.user })
  }
}

function onEmailInput() {
  emailError.value = false
  authError.value = ''
  emailSuggestion.value = null
}

/**
 * Faute de frappe probable dans le domaine (« gmial.com ») : on propose la correction avant
 * d'envoyer le code, une seule fois par adresse. « Non » garde l'adresse telle quelle.
 */
const emailSuggestion = ref<string | null>(null)
const suggestionDeclinedFor = ref('')
function acceptSuggestion() {
  if (!emailSuggestion.value) return
  email.value = emailSuggestion.value
  emailSuggestion.value = null
  goPassword()
}
function declineSuggestion() {
  suggestionDeclinedFor.value = email.value.trim().toLowerCase()
  emailSuggestion.value = null
  goPassword()
}

async function goPassword() {
  if (!email.value.includes('@')) {
    emailError.value = true
    return
  }
  const suggestion = suggestEmail(email.value)
  if (suggestion && suggestionDeclinedFor.value !== email.value.trim().toLowerCase()) {
    emailSuggestion.value = suggestion
    return
  }
  emailSuggestion.value = null
  authError.value = ''
  loading.value = true
  try {
    const { has_password } = await auth.checkEmail(email.value)
    if (has_password) {
      step.value = 'password'
    } else {
      codeContext.value = 'login'
      await auth.requestOtp(email.value)
      step.value = 'code'
    }
  } catch (e) {
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Une erreur est survenue.') : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

/* ---- Continuer avec Google (masqué tant que la configuration Firebase manque, voir utils/googleSignIn.ts) ---- */
const google = useGoogleSignIn()
const googleLoading = ref(false)
async function continueWithGoogle() {
  if (googleLoading.value || loading.value) return
  authError.value = ''
  googleLoading.value = true
  try {
    let signed: Awaited<ReturnType<typeof google.signIn>>
    try {
      signed = await google.signIn()
    } catch (e) {
      const text = googleErrorText((e as { code?: string })?.code)
      if (text) authError.value = text
      return
    }
    if (signed.email) email.value = signed.email
    // Nom proposé par Google : pré-remplit l'inscription d'un nouveau compte, toujours modifiable.
    const name = splitDisplayName(signed.displayName)
    if (!firstName.value) firstName.value = name.firstName
    if (!lastName.value) lastName.value = name.lastName
    await handleOutcome(await auth.loginWithGoogle(signed.token))
  } catch (e) {
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'La connexion avec Google a échoué.') : 'La connexion avec Google a échoué.'
  } finally {
    googleLoading.value = false
  }
}

const password = ref('')

async function submitPassword() {
  authError.value = ''
  loading.value = true
  try {
    const outcome = await auth.login(email.value, password.value)
    await handleOutcome(outcome)
  } catch (e) {
    authError.value = e instanceof ApiRequestError
      ? (e.mapped.kind === 'auth' ? 'Email ou mot de passe incorrect.' : errorText(e.mapped, 'Une erreur est survenue.'))
      : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

function backToEmail() {
  step.value = 'email'
  emailError.value = false
  authError.value = ''
}

async function toCodeFromPassword() {
  authError.value = ''
  loading.value = true
  try {
    codeContext.value = 'login'
    await auth.requestOtp(email.value)
    codeDigits.value = ['', '', '', '', '', '']
    step.value = 'code'
  } catch (e) {
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Une erreur est survenue.') : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

async function toForgotOtp() {
  authError.value = ''
  loading.value = true
  try {
    codeContext.value = 'reset'
    resetMethod.value = 'otp'
    await auth.forgotPassword(email.value)
    codeDigits.value = ['', '', '', '', '', '']
    step.value = 'code'
  } catch (e) {
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Une erreur est survenue.') : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

/* ---- Code à 6 chiffres ---- */
const codeContext = ref<CodeContext>('login')
const codeDigits = ref(['', '', '', '', '', ''])
const codeError = ref(false)
const codeInputs = ref<(HTMLInputElement | null)[]>([])

function setCodeInput(i: number, el: Element | null) {
  codeInputs.value[i] = el as HTMLInputElement | null
}

/**
 * Saisie du code : une case par chiffre, mais un collage (ou le remplissage automatique du
 * téléphone, qui met les 6 chiffres dans la première case) se répartit sur les cases suivantes.
 * Le 6e chiffre envoie le code sans attendre « Vérifier ».
 */
function fillDigits(from: number, digits: string) {
  const chars = digits.replace(/\D/g, '').slice(0, 6 - from).split('')
  chars.forEach((d, k) => { codeDigits.value[from + k] = d })
  codeError.value = false
  authError.value = ''
  const next = Math.min(from + chars.length, 5)
  codeInputs.value[next]?.focus()
  if (codeDigits.value.every(d => d)) verifyCode()
}

function onCodeInput(i: number, e: Event) {
  const input = e.target as HTMLInputElement
  const digits = input.value.replace(/\D/g, '')
  if (digits.length > 1) {
    input.value = codeDigits.value[i] ?? ''
    fillDigits(i, digits)
    return
  }
  codeDigits.value[i] = digits
  input.value = digits
  codeError.value = false
  authError.value = ''
  if (!digits) return
  if (i < 5) codeInputs.value[i + 1]?.focus()
  if (codeDigits.value.every(d => d)) verifyCode()
}

function onCodePaste(i: number, e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text') ?? ''
  if (!/\d/.test(text)) return
  e.preventDefault()
  fillDigits(/^\D*\d{6}/.test(text) ? 0 : i, text)
}

/** Retour arrière dans une case vide : on recule d'une case et on l'efface ; flèches pour se déplacer. */
function onCodeKeydown(i: number, e: KeyboardEvent) {
  if (e.key === 'Backspace' && !codeDigits.value[i] && i > 0) {
    e.preventDefault()
    codeDigits.value[i - 1] = ''
    codeInputs.value[i - 1]?.focus()
  } else if (e.key === 'ArrowLeft' && i > 0) {
    e.preventDefault()
    codeInputs.value[i - 1]?.focus()
  } else if (e.key === 'ArrowRight' && i < 5) {
    e.preventDefault()
    codeInputs.value[i + 1]?.focus()
  } else if (e.key === 'Enter') {
    verifyCode()
  }
}

/* ---- Renvoyer le code (compte à rebours, et délai imposé par l'API s'il y en a un) ---- */
const RESEND_DELAY = 30
const resendIn = ref(0)
const resending = ref(false)
const resendInfo = ref('')
let resendTimer: ReturnType<typeof setInterval> | null = null

function startResendCountdown(seconds = RESEND_DELAY) {
  if (resendTimer) clearInterval(resendTimer)
  resendIn.value = seconds
  resendTimer = setInterval(() => {
    resendIn.value -= 1
    if (resendIn.value <= 0 && resendTimer) {
      clearInterval(resendTimer)
      resendTimer = null
    }
  }, 1000)
}

// Chaque arrivée sur l'étape « code » suit un envoi réussi : le compte à rebours part, la 1re case prend le focus.
watch(step, s => {
  if (s !== 'code') return
  resendInfo.value = ''
  startResendCountdown()
  nextTick(() => codeInputs.value[0]?.focus())
})

async function resendCode() {
  if (resendIn.value > 0 || resending.value) return
  resending.value = true
  authError.value = ''
  codeError.value = false
  resendInfo.value = ''
  try {
    if (codeContext.value === 'reset') await auth.forgotPassword(email.value)
    else await auth.requestOtp(email.value)
    codeDigits.value = ['', '', '', '', '', '']
    resendInfo.value = `Nouveau code envoyé à ${email.value}. Le précédent n'est plus valable.`
    startResendCountdown()
    nextTick(() => codeInputs.value[0]?.focus())
  } catch (e) {
    if (e instanceof ApiRequestError && e.mapped.kind === 'rate_limited') startResendCountdown(e.mapped.retryAfterSeconds ?? RESEND_DELAY * 2)
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, "Le code n'a pas pu être renvoyé.") : "Le code n'a pas pu être renvoyé."
  } finally {
    resending.value = false
  }
}

async function verifyCode() {
  if (loading.value) return
  const code = codeDigits.value.join('')
  if (code.length < 6) {
    codeError.value = true
    return
  }
  authError.value = ''
  resendInfo.value = ''

  if (codeContext.value === 'reset') {
    // Le code n'est vérifié qu'au moment de POST /auth/reset-password, avec le
    // nouveau mot de passe dans la même requête — pas d'appel intermédiaire ici.
    resetMethod.value = 'otp'
    step.value = 'forgot'
    return
  }

  loading.value = true
  try {
    const outcome = await auth.verifyOtp(email.value, code)
    await handleOutcome(outcome)
  } catch (e) {
    codeError.value = true
    authError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Code incorrect ou expiré.') : 'Code incorrect ou expiré.'
  } finally {
    loading.value = false
  }
}

function toRecovery() {
  codeContext.value = 'reset'
  resetMethod.value = 'recovery'
  authError.value = ''
  step.value = 'forgot'
}

/* ---- Inscription (complément de profil, après première vérification) ---- */
const onboardingApi = useOnboardingApi()
const firstName = ref('')
const lastName = ref('')
const signupError = ref('')
watch([firstName, lastName], () => { signupError.value = '' })

const ROLES = [
  { id: 'locataire', label: 'Je cherche un logement', hint: 'Réserver, payer mon loyer, suivre ma caution', icon: House, tint: 'bg-green-50 text-green-700' },
  { id: 'bailleur', label: 'Je loue mes biens', hint: 'Publier, encaisser, gérer mes baux', icon: KeyRound, tint: 'bg-clay-100 text-clay-700' },
  { id: 'artisan', label: 'Je suis artisan', hint: "Recevoir des interventions d'entretien et de réparation", icon: Hammer, tint: 'bg-info-bg text-info-fg' }
] as const

const role = useAuthRole()
/** `?role=bailleur` (bouton de /louer), ou la fenêtre ouverte depuis une annonce : l'inscription démarre sur le bon profil. */
if (props.initialRole) role.value = props.initialRole
/**
 * La question du profil n'est plus posée d'office : la plupart des inscrits cherchent un logement,
 * et un propriétaire arrive presque toujours par /louer (?role=bailleur). Le choix reste à un toucher.
 */
const showRoleChoice = ref(false)
const currentRole = computed(() => ROLES.find(r => r.id === role.value) ?? ROLES[0])

/**
 * Nom + rôle enregistrés pour de vrai via /onboarding/draft puis /finalize
 * (voir utils/onboarding.ts) — jusqu'au Lot 44 ils restaient locaux : tout
 * compte neuf restait `tenant` sans nom, quel que soit le choix fait ici.
 */
async function createAccount() {
  signupError.value = validateSignup({ firstName: firstName.value, lastName: lastName.value }) ?? ''
  if (signupError.value) return
  loading.value = true
  try {
    await onboardingApi.saveDraft({
      first_name: firstName.value.trim(),
      last_name: lastName.value.trim(),
      role: SIGNUP_ROLE_TO_API[role.value]
    })
    await onboardingApi.finalize()
    // La session ouverte par le code garde le rôle de départ (« tenant ») même après finalize et
    // même après un rafraîchissement : un artisan ou un propriétaire tout neuf recevait des 403 sur
    // son propre espace (constaté en live, Lot 54). Basculer sur le rôle choisi émet un jeton juste.
    try {
      await auth.switchRole(SIGNUP_ROLE_TO_API[role.value])
    } catch {
      await auth.fetchMe()
    }
    // Vérification d'identité au moment du besoin (audit « utilisateur le moins instruit », #5) : elle n'est plus
    // imposée à l'inscription. Signer un bail, payer un séjour ou retirer de l'argent la demandent d'eux-mêmes, avec
    // retour à la page d'origine ; l'accueil de chaque espace la propose aussi en première étape.
    await props.finish({ kind: 'created', role: SIGNUP_ROLE_TO_API[role.value] })
  } catch (e) {
    signupError.value = e instanceof ApiRequestError ? errorText(e.mapped, "La création du compte a échoué. Réessayez.") : "La création du compte a échoué. Réessayez."
  } finally {
    loading.value = false
  }
}

/* ---- Mot de passe oublié / réinitialisation ---- */
const resetMethod = ref<ResetMethod>('otp')
const recoveryCode = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const resetError = ref('')

async function submitReset() {
  resetError.value = ''
  if (resetMethod.value === 'recovery' && recoveryCode.value.trim().length < 6) {
    resetError.value = 'Saisissez votre code de secours.'
    return
  }
  if (newPassword.value.length < 8) {
    resetError.value = 'Le mot de passe doit contenir au moins 8 caractères.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    resetError.value = 'Les deux mots de passe ne correspondent pas.'
    return
  }

  loading.value = true
  try {
    await auth.resetPassword({
      email: email.value,
      new_password: newPassword.value,
      ...(resetMethod.value === 'otp' ? { code: codeDigits.value.join('') } : { recovery_code: recoveryCode.value.trim() })
    })
    const outcome = await auth.login(email.value, newPassword.value)
    await handleOutcome(outcome)
  } catch (e) {
    resetError.value = e instanceof ApiRequestError ? errorText(e.mapped, 'Une erreur est survenue.') : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

/* ---- Titre de l'étape : ici sur la page, dans l'en-tête de la fenêtre sinon ---- */
const HEADINGS: Record<AuthStep, string> = {
  email: 'Entrer sur Ekaaro',
  password: 'Votre mot de passe',
  code: 'Votre code à 6 chiffres',
  signup: 'Créer votre compte',
  forgot: 'Nouveau mot de passe'
}
const heading = computed(() => HEADINGS[step.value])
watch(step, value => emit('state', { step: value, heading: HEADINGS[value] }), { immediate: true })
const emailIntro = computed(() => (props.reason
  ? `Pour ${props.reason}, écrivez votre adresse email, puis appuyez sur «\u00a0Continuer\u00a0».`
  : 'Écrivez votre adresse email, puis appuyez sur «\u00a0Continuer\u00a0».'))
const headingClass = 'm-0 font-display text-[30px] font-extrabold leading-[1.1] tracking-[-.035em]'
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <template v-if="step === 'email'">
      <h1 v-if="!compact" :class="headingClass">{{ heading }}</h1>
      <p class="mb-6 text-[16px] leading-[1.5] text-[var(--text-muted)]" :class="compact ? 'mt-0' : 'mt-2.5'">{{ emailIntro }}</p>
      <label class="block">
        <span :class="LABEL_CLASS">Adresse email</span>
        <input
          v-model="email"
          type="email"
          autocomplete="email"
          inputmode="email"
          placeholder="vous@exemple.bj"
          :class="[INPUT_CLASS, emailError ? 'border-danger-border' : 'border-[var(--border-default)]']"
          @input="onEmailInput"
          @keydown.enter="goPassword"
        >
      </label>
      <p v-if="emailError" class="mb-0 mt-[7px] text-[14px] font-semibold text-danger-fg">Adresse email invalide. Vérifiez l'orthographe ou créez un compte.</p>
      <div v-if="emailSuggestion" class="mt-3 rounded-md border border-warn-border bg-warn-bg px-3.5 py-3" role="alert" data-testid="email-suggestion">
        <p class="m-0 text-[15px] leading-[1.5] text-warn-fg">Vouliez-vous dire <strong class="break-all">{{ emailSuggestion }}</strong> ?</p>
        <div class="mt-2.5 flex flex-wrap gap-2">
          <CoreButton size="sm" :disabled="loading" @click="acceptSuggestion">Oui, corriger</CoreButton>
          <CoreButton size="sm" tone="secondary" :disabled="loading" @click="declineSuggestion">Non, mon adresse est juste</CoreButton>
        </div>
      </div>
      <p v-if="authError" class="mb-0 mt-[7px] text-[14px] font-semibold text-danger-fg">{{ authError }}</p>
      <CoreButton v-if="!emailSuggestion" size="lg" full-width class="mt-4.5" :disabled="loading || googleLoading" @click="goPassword">{{ loading ? 'Un instant…' : 'Continuer' }}</CoreButton>
      <template v-if="google.available">
        <div class="my-4 flex items-center gap-3 text-[13px] font-bold uppercase tracking-[.05em] text-[var(--text-faint)]" aria-hidden="true"><span class="h-px flex-1 bg-[var(--border-subtle)]" />ou<span class="h-px flex-1 bg-[var(--border-subtle)]" /></div>
        <button
          type="button"
          class="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-md border border-[var(--border-default)] bg-white text-[16px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-page)] disabled:opacity-60"
          :disabled="loading || googleLoading"
          data-testid="google-signin"
          @click="continueWithGoogle"
        >
          <svg class="h-5 w-5 flex-none" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
          {{ googleLoading ? 'Connexion…' : 'Continuer avec Google' }}
        </button>
      </template>
      <p class="mb-0 mt-4 text-[14px] leading-[1.5] text-[var(--text-muted)]">Pas encore de compte ? Faites pareil : nous vous envoyons un code et le compte se crée.</p>
      <!-- Dans la fenêtre, la photo et la promesse de la page /connexion manquent : une ligne les remplace. -->
      <!-- Sur mobile seulement : à partir de md, le panneau photo de la fenêtre dit la même chose. -->
      <p v-if="compact" class="mb-0 mt-3.5 flex items-start gap-2 rounded-md bg-[var(--surface-page)] px-3.5 py-2.5 text-[14px] leading-[1.5] text-[var(--text-secondary)] md:hidden">
        <CoreLockIcon :size="14" class="mt-[3px] text-green-700" />
        <span>La caution d'un bail est versée à Ekaaro, jamais au propriétaire.</span>
      </p>
    </template>

    <template v-else-if="step === 'password'">
      <button type="button" class="mb-4.5 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700" @click="backToEmail"><ArrowLeft class="h-4 w-4" :stroke-width="1.9" />Changer d'email</button>
      <h1 v-if="!compact" :class="headingClass">{{ heading }}</h1>
      <p class="mb-6 mt-2.5 text-[16px] text-[var(--text-muted)]">Compte <strong class="text-[var(--text-primary)]">{{ email }}</strong></p>
      <label class="block">
        <span :class="LABEL_CLASS">Mot de passe</span>
        <input v-model="password" type="password" autocomplete="current-password" placeholder="••••••••••" :class="[INPUT_CLASS, 'border-[var(--border-default)]']" @keydown.enter="submitPassword">
      </label>
      <p v-if="authError" class="mb-0 mt-[7px] text-[14px] font-semibold text-danger-fg">{{ authError }}</p>
      <CoreButton size="lg" full-width class="mt-4.5" :disabled="loading" @click="submitPassword">{{ loading ? 'Connexion…' : 'Se connecter' }}</CoreButton>
      <div class="mt-5 flex flex-col gap-2.5">
        <button type="button" class="text-left text-[15px] font-semibold text-green-700" @click="toCodeFromPassword">Recevoir plutôt un code par email</button>
        <button type="button" class="text-left text-[15px] font-semibold text-[var(--text-muted)]" @click="toForgotOtp">Mot de passe oublié</button>
      </div>
    </template>

    <template v-else-if="step === 'code'">
      <button type="button" class="mb-4.5 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700" @click="backToEmail"><ArrowLeft class="h-4 w-4" :stroke-width="1.9" />Retour</button>
      <h1 v-if="!compact" :class="headingClass">{{ heading }}</h1>
      <p class="mb-6 mt-2.5 text-[16px] leading-[1.5] text-[var(--text-muted)]">
        Nous l'avons envoyé <strong class="text-[var(--text-primary)]">par email</strong> à {{ email || 'votre adresse' }}. Il n'arrive pas par SMS.
      </p>
      <div class="flex gap-2 sm:gap-2.5" role="group" aria-label="Code à 6 chiffres">
        <input
          v-for="(d, i) in codeDigits"
          :key="i"
          :ref="(el) => setCodeInput(i, el as Element)"
          :value="d"
          inputmode="numeric"
          pattern="[0-9]*"
          :autocomplete="i === 0 ? 'one-time-code' : 'off'"
          :aria-label="`Chiffre ${i + 1} sur 6`"
          class="h-14 w-full min-w-0 rounded-md border bg-[var(--surface-input)] text-center font-mono text-[22px] font-bold outline-none focus:border-green-600 sm:h-[60px]"
          :class="codeError ? 'border-danger-border text-danger-fg' : d ? 'border-green-600 text-[var(--text-primary)]' : 'border-[var(--border-default)] text-[var(--text-primary)]'"
          @input="onCodeInput(i, $event)"
          @paste="onCodePaste(i, $event)"
          @keydown="onCodeKeydown(i, $event)"
          @focus="($event.target as HTMLInputElement).select()"
        >
      </div>
      <p v-if="codeError || authError" class="mb-0 mt-[7px] text-[14px] font-semibold text-danger-fg">{{ authError || 'Code incomplet : saisissez les 6 chiffres.' }}</p>
      <p v-else-if="resendInfo" class="mb-0 mt-3.5 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900">{{ resendInfo }}</p>
      <CoreButton size="lg" full-width class="mt-4.5" :disabled="loading" @click="verifyCode">{{ loading ? 'Vérification…' : 'Vérifier' }}</CoreButton>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p v-if="resendIn > 0" class="m-0 text-[14px] text-[var(--text-muted)]">Renvoyer le code dans <span class="font-mono font-bold">{{ resendIn }} s</span></p>
        <button v-else type="button" class="text-[14px] font-bold text-green-700 disabled:opacity-50" :disabled="resending" @click="resendCode">{{ resending ? 'Envoi…' : 'Renvoyer le code' }}</button>
        <button v-if="codeContext === 'reset'" type="button" class="text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700" @click="toRecovery">J'utilise un code de secours</button>
      </div>
      <p class="mb-0 mt-3 text-[13px] text-[var(--text-faint)]">Rien reçu ? Vérifiez vos indésirables avant de demander un nouveau code.</p>
    </template>

    <template v-else-if="step === 'signup'">
      <h1 v-if="!compact" :class="headingClass">{{ heading }}</h1>
      <p class="mb-6 mt-2.5 text-[16px] text-[var(--text-muted)]">Email vérifié : {{ email || 'votre adresse' }}</p>
      <div class="grid grid-cols-2 gap-3">
        <FormsInput v-model="firstName" label="Prénom" placeholder="Sèdjro" />
        <FormsInput v-model="lastName" label="Nom" placeholder="Aholou" />
      </div>
      <!-- Profil : réglé par défaut (logement, ou celui demandé par ?role=), modifiable d'un toucher. -->
      <div v-if="!showRoleChoice" class="mt-5.5 flex items-center gap-3.5 rounded-md border border-[var(--border-default)] p-3.5">
        <div class="grid h-10 w-10 flex-none place-items-center rounded-sm" :class="currentRole.tint"><component :is="currentRole.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" /></div>
        <p class="m-0 flex-1 text-[16px] font-bold">{{ currentRole.label }}</p>
        <button type="button" class="min-h-11 flex-none px-1 text-[15px] font-bold text-green-700" @click="showRoleChoice = true">Changer</button>
      </div>
      <p v-if="!showRoleChoice && role === 'locataire'" class="mb-0 mt-2 text-[14px] leading-[1.5] text-[var(--text-muted)]">Vous louez vos biens ou vous êtes artisan ? Appuyez sur « Changer ».</p>
      <p v-if="showRoleChoice" class="mb-2.5 mt-5.5 text-[14px] font-bold">Vous venez sur Ekaaro pour…</p>
      <div v-if="showRoleChoice" class="flex flex-col gap-2.5" role="radiogroup" aria-label="Votre profil">
        <button
          v-for="r in ROLES"
          :key="r.id"
          type="button"
          role="radio"
          :aria-checked="role === r.id"
          class="flex w-full cursor-pointer items-center gap-3.5 rounded-md p-3.5 text-left transition-all"
          :class="role === r.id ? 'border-2 border-green-600 bg-green-50' : 'border border-[var(--border-default)] bg-white'"
          @click="role = r.id"
        >
          <div class="grid h-10 w-10 flex-none place-items-center rounded-sm" :class="r.tint"><component :is="r.icon" class="h-[18px] w-[18px]" :stroke-width="1.9" /></div>
          <div class="flex-1">
            <p class="m-0 text-[16px] font-bold">{{ r.label }}</p>
            <p class="mb-0 mt-[3px] text-[14px] text-[var(--text-muted)]">{{ r.hint }}</p>
          </div>
          <span
            class="grid h-5 w-5 flex-none place-items-center rounded-pill text-white"
            :class="role === r.id ? 'bg-green-600' : 'border-2 border-[var(--border-default)] bg-transparent'"
          ><Check v-if="role === r.id" class="h-3 w-3" :stroke-width="3" /></span>
        </button>
      </div>
      <p v-if="signupError" class="mb-0 mt-3.5 text-[14px] font-semibold text-danger-fg">{{ signupError }}</p>
      <CoreButton size="lg" full-width class="mt-5" :disabled="loading" @click="createAccount">{{ loading ? 'Création du compte…' : 'Créer mon compte' }}</CoreButton>
      <p class="mb-0 mt-3.5 text-[14px] leading-[1.5] text-[var(--text-faint)]">
        En continuant, vous acceptez les <NuxtLink :to="{ path: '/legal', query: { doc: 'conditions' } }" class="font-semibold text-green-700">conditions d'utilisation</NuxtLink>
        et la <NuxtLink :to="{ path: '/legal', query: { doc: 'confidentialite' } }" class="font-semibold text-green-700">politique de confidentialité</NuxtLink>.
      </p>
    </template>

    <template v-else-if="step === 'forgot'">
      <button type="button" class="mb-4.5 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-muted)] hover:text-green-700" @click="backToEmail"><ArrowLeft class="h-4 w-4" :stroke-width="1.9" />Retour</button>
      <h1 v-if="!compact" :class="headingClass">{{ heading }}</h1>
      <p class="mb-6 mt-2.5 text-[16px] text-[var(--text-muted)]">
        {{ resetMethod === 'otp' ? 'Code vérifié.' : 'Utilisez un de vos codes de secours.' }} Choisissez un mot de passe d'au moins 8 caractères.
      </p>
      <label v-if="resetMethod === 'recovery'" class="mb-3 block">
        <span :class="LABEL_CLASS">Code de secours</span>
        <input v-model="recoveryCode" placeholder="a1b2c3d4" autocomplete="off" :class="[INPUT_CLASS, 'border-[var(--border-default)] font-mono']">
      </label>
      <label class="block">
        <span :class="LABEL_CLASS">Nouveau mot de passe</span>
        <input v-model="newPassword" type="password" autocomplete="new-password" placeholder="••••••••••" :class="[INPUT_CLASS, 'border-[var(--border-default)]']">
        <span class="mt-[7px] block text-[14px] text-[var(--text-faint)]">8 caractères au moins.</span>
      </label>
      <label class="mt-3 block">
        <span :class="LABEL_CLASS">Confirmer le mot de passe</span>
        <input v-model="confirmPassword" type="password" autocomplete="new-password" placeholder="••••••••••" :class="[INPUT_CLASS, 'border-[var(--border-default)]']" @keydown.enter="submitReset">
      </label>
      <p v-if="resetError" class="mb-0 mt-[7px] text-[14px] font-semibold text-danger-fg">{{ resetError }}</p>
      <CoreButton size="lg" full-width class="mt-4.5" :disabled="loading" @click="submitReset">{{ loading ? 'Enregistrement…' : 'Enregistrer et me connecter' }}</CoreButton>
    </template>
    <!-- Aide humaine à toutes les étapes : un code qui n'arrive pas, une adresse oubliée… -->
    <LayoutHelpWhatsApp topic="connexion" class="mt-8 justify-start px-0" />
  </div>
</template>
