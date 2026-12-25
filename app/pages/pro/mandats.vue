<script setup lang="ts">
import { Briefcase, CircleX, UserCheck, UserPlus, X } from '@lucide/vue'
import type { ActionMenuItem } from '~/components/core/ActionMenu.vue'
import type { Mandate, Membership, MyTeam } from '~/types/team'
import type { UserRole } from '~/types/auth'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { agentName, inTeam, MANDATE_STATUS, mandateClosed, mandatorName, mandatorTeam, propertiesOfAgent, sortMandates } from '~/utils/team'
import { frDate } from '~/utils/dates'

definePageMeta({ layout: 'pro' })

/**
 * Mandats d'agent : une ligne par mandat ; inviter, confier des biens et confirmer s'ouvrent dans
 * une fenêtre. Un mandat actif donne la gestion des biens confiés (#76) ; d'autres droits passent
 * par l'équipe. Vue dans l'URL (`?vue=mandants`), mandat mis en avant par `?mandate=`.
 */
const route = useRoute()
const router = useRouter()
const mandatesApi = useMandatesApi()
const propertiesApi = useLandlordPropertiesApi()
const authApi = useAuthApi()
const teamApi = useTeamApi()
const authUser = useAuthUser()
const teamContext = useTeamContext()

interface MandateProperty { id: string; name: string; owner_id: string; agent_id: string | null }
const roles = ref<UserRole[]>([])
const managed = ref<Mandate[]>([])
const mine = ref<Mandate[]>([])
const properties = ref<MandateProperty[]>([])
const myTeam = ref<MyTeam | null>(null)
const memberships = ref<Membership[]>([])
const state = ref<'loading' | 'error' | 'ready'>('loading')
/** Liste chargée, et la nôtre (pas celle d'une équipe pour laquelle on agit) : sinon on ne dit pas « aucun bien confié ». */
const propertiesKnown = ref(false)
const highlight = computed(() => (typeof route.query.mandate === 'string' ? route.query.mandate : null))

const isMandator = computed(() => roles.value.includes('landlord') || roles.value.includes('agency'))
const isAgent = computed(() => roles.value.includes('agent'))

const VIEWS = [{ value: 'agents', label: 'Mes agents' }, { value: 'mandants', label: 'Mes mandants' }]
const tab = computed<'agents' | 'mandants'>(() => {
  if (!isMandator.value) return 'mandants'
  if (!isAgent.value) return 'agents'
  if (route.query.vue === 'mandants') return 'mandants'
  if (highlight.value && mine.value.some(x => x.id === highlight.value)) return 'mandants'
  return 'agents'
})
function setTab(v: string) {
  const { vue: _, mandate: __, ...rest } = route.query
  router.replace({ query: v === 'mandants' ? { ...rest, vue: 'mandants' } : rest })
  clearMessages()
}

async function load() {
  try {
    roles.value = (await authApi.fetchRoles()).roles
    const [m, a, p, t, ms] = await Promise.allSettled([
      isMandator.value ? mandatesApi.managed() : Promise.resolve([]),
      isAgent.value ? mandatesApi.mine() : Promise.resolve([]),
      isMandator.value || isAgent.value ? propertiesApi.fetchMine({ limit: 100 }) : Promise.resolve(null),
      isMandator.value ? teamApi.fetchMyTeam() : Promise.resolve(null),
      isAgent.value ? teamApi.fetchMemberships() : Promise.resolve([])
    ])
    if (m.status === 'rejected' || a.status === 'rejected') throw new Error('mandats')
    managed.value = m.value
    mine.value = a.value
    propertiesKnown.value = p.status === 'fulfilled' && !teamContext.value
    // Un logement sans immeuble remonte comme un bien « virtuel » (id = id du logement) : l'API n'y désigne pas d'agent.
    properties.value = p.status === 'fulfilled' && p.value
      ? p.value.data.flatMap(x => ('_virtual' in x || !('owner_id' in x) ? [] : [{ id: x.id, name: x.name, owner_id: x.owner_id, agent_id: x.agent_id ?? null }]))
      : []
    myTeam.value = t.status === 'fulfilled' ? t.value : null
    memberships.value = ms.status === 'fulfilled' ? ms.value : []
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}
onMounted(load)

/** Lien profond suivi même quand on est déjà sur la page (clic de notification). */
watch([highlight, state], ([id, s]) => {
  if (id && s === 'ready') nextTick(() => document.getElementById(`mandate-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
})

const flash = ref('')
const failure = ref('')
function clearMessages() {
  flash.value = ''
  failure.value = ''
}
const { request, busy, error, ask, close: closeAsk, confirm } = useConfirmAction()

/** Action directe, sans fenêtre (accepter un mandat, devenir agent) : l'échec s'affiche en haut de la page. */
const running = ref<string | null>(null)
async function run(id: string, action: () => Promise<unknown>, done: string, fallback: string) {
  if (running.value) return
  running.value = id
  clearMessages()
  try {
    await action()
    flash.value = done
    await load()
  } catch (e) {
    failure.value = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
  } finally {
    running.value = null
  }
}

/* ---- Propriétaire ou agence : mes agents ---- */
const myAgents = computed(() => sortMandates(managed.value))
const ownProperties = computed(() => properties.value.filter(p => p.owner_id === authUser.value?.id))
const agentNames = computed(() => Object.fromEntries(managed.value.map(m => [m.agent_id, agentName(m)])))
const summary = computed(() => {
  const active = managed.value.filter(m => m.status === 'active').length
  const waiting = managed.value.filter(m => m.status === 'pending').length
  return [
    active ? `${active} agent${active > 1 ? 's' : ''} sous mandat` : 'Aucun agent sous mandat',
    waiting ? `${waiting} invitation${waiting > 1 ? 's' : ''} en attente` : ''
  ].filter(Boolean).join(' · ')
})

const inviting = ref(false)
async function onInvited(contact: string) {
  inviting.value = false
  flash.value = `Invitation envoyée à ${contact}. Sa réponse vous sera notifiée.`
  await load()
}
const assigning = ref<Mandate | null>(null)
async function onAssigned() {
  if (assigning.value) flash.value = `Biens confiés à ${agentName(assigning.value)} mis à jour.`
  assigning.value = null
  await load()
}

function agentMenu(m: Mandate): ActionMenuItem[] {
  if (m.status === 'pending') return [{ key: 'end', label: "Annuler l'invitation", icon: X, danger: true }]
  const team = inTeam(myTeam.value, m.agent?.email)
  const invite = m.agent?.email ? `/pro/equipe?invite=${encodeURIComponent(m.agent.email)}` : '/pro/equipe'
  return [
    team
      ? { key: 'team', label: team === 'active' ? "Voir son accès d'équipe" : "Voir son invitation d'équipe", icon: UserCheck, to: '/pro/equipe' }
      : { key: 'team', label: 'Inviter dans mon équipe', icon: UserPlus, to: invite },
    { key: 'end', label: 'Mettre fin au mandat', icon: CircleX, danger: true }
  ]
}
function askEnd(m: Mandate) {
  clearMessages()
  const name = agentName(m)
  if (m.status === 'pending') {
    ask({
      title: "Annuler l'invitation ?",
      text: `${name} ne pourra plus l'accepter.`,
      confirm: "Annuler l'invitation",
      fallback: "L'invitation n'a pas pu être annulée.",
      run: async () => { await mandatesApi.revoke(m.id); flash.value = `Invitation de ${name} annulée.`; await load() }
    })
    return
  }
  const n = propertiesOfAgent(ownProperties.value, m.agent_id).length
  ask({
    title: `Mettre fin au mandat de ${name} ?`,
    text: [
      n ? `Cette personne ne gère plus ${n > 1 ? `les ${n} biens confiés` : 'le bien confié'} et en est prévenue.` : 'Cette personne en est prévenue.',
      inTeam(myTeam.value, m.agent?.email) === 'active' ? "Son accès d'équipe reste ouvert : retirez-le depuis la page Équipe." : ''
    ].filter(Boolean).join(' '),
    confirm: 'Mettre fin',
    fallback: "Le mandat n'a pas pu être terminé.",
    // L'API retire elle-même l'agent de tous les biens du mandant (#76).
    run: async () => { await mandatesApi.revoke(m.id); flash.value = `Mandat de ${name} terminé.`; await load() }
  })
}

/* ---- Agent : mes mandants ---- */
const myMandators = computed(() => sortMandates(mine.value))
function entrusted(m: Mandate) {
  return propertiesOfAgent(properties.value, m.agent_id).filter(p => p.owner_id === (m.landlord_id ?? m.agency_id))
}
function mandatorMenu(m: Mandate): ActionMenuItem[] {
  if (m.status === 'pending') return [{ key: 'reject', label: 'Refuser', icon: X, danger: true }]
  return [
    ...(mandatorTeam(memberships.value, m) ? [{ key: 'team', label: "Voir mon accès d'équipe", icon: UserCheck, to: '/pro/equipe' }] : []),
    { key: 'end', label: 'Mettre fin au mandat', icon: CircleX, danger: true }
  ]
}
function accept(m: Mandate) {
  return run(m.id, () => mandatesApi.respond(m.id, 'accept'), `Mandat accepté : ${mandatorName(m)} peut maintenant vous confier des biens.`, "Le mandat n'a pas pu être accepté.")
}
function askLeave(m: Mandate, key: string) {
  clearMessages()
  const name = mandatorName(m)
  if (key === 'reject') {
    ask({
      title: `Refuser le mandat de ${name} ?`,
      text: 'Il faudra une nouvelle invitation pour travailler ensemble.',
      confirm: 'Refuser',
      keep: 'Annuler',
      fallback: "Le refus n'a pas pu être enregistré.",
      run: async () => { await mandatesApi.respond(m.id, 'reject'); flash.value = `Mandat de ${name} refusé.`; await load() }
    })
    return
  }
  ask({
    title: `Mettre fin au mandat de ${name} ?`,
    text: 'Vous ne gérez plus ses biens. Il faudra une nouvelle invitation pour reprendre.',
    confirm: 'Mettre fin',
    fallback: "Le mandat n'a pas pu être terminé.",
    run: async () => { await mandatesApi.revoke(m.id); flash.value = `Mandat de ${name} terminé.`; await load() }
  })
}
function becomeAgent() {
  return run('role', () => authApi.addRole('agent'), 'Vous êtes agent : propriétaires et agences peuvent vous mandater avec votre e-mail.', "Le rôle agent n'a pas pu être activé.")
}

/* ---- Affichage ---- */
/** E-mail et téléphone, sans répéter ce qui sert déjà de nom (agent sans prénom ni nom). */
function contactOf(m: Mandate) {
  return [m.agent?.email, m.agent?.phone_number].filter(v => v && v !== agentName(m)).join(' · ') || undefined
}
function day(iso: string) {
  return frDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
}
/** À droite d'une ligne : les biens confiés d'un mandat actif, sinon son état et sa date. */
function stateOf(m: Mandate, list: { name: string }[]): { text: string; tone?: 'warn'; detail?: string } {
  if (m.status === 'pending') return { text: MANDATE_STATUS.pending.label, tone: 'warn', detail: `Invitation du ${day(m.created_at)}` }
  if (mandateClosed(m.status)) return { text: MANDATE_STATUS[m.status].label, detail: `Le ${day(m.updated_at)}` }
  if (!propertiesKnown.value) return { text: MANDATE_STATUS.active.label }
  if (!list.length) return { text: 'Aucun bien confié' }
  return { text: `${list.length} bien${list.length > 1 ? 's' : ''} confié${list.length > 1 ? 's' : ''}`, detail: list.map(p => p.name).join(', ') }
}
const rowClass = (m: Mandate) => (m.id === highlight.value ? '-mx-2 rounded-lg bg-green-50 px-2' : '')
const LIST = 'm-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5'
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="state === 'loading'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger vos mandats pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <template v-else>
      <div v-if="isMandator && isAgent" class="mb-4.5 max-w-full overflow-x-auto [&_button]:whitespace-nowrap">
        <FormsSegmentedControl :options="VIEWS" :model-value="tab" size="sm" @update:model-value="setTab" />
      </div>
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>
      <p v-if="failure" class="mb-4.5 mt-0 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[14px] font-semibold text-danger-fg-deep" role="alert">{{ failure }}</p>

      <!-- Propriétaire ou agence : mes agents -->
      <template v-if="tab === 'agents'">
        <div v-if="managed.length" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
          <p class="m-0 text-[15px] text-[var(--text-muted)]">{{ summary }}</p>
          <CoreButton @click="clearMessages(); inviting = true"><span class="inline-flex items-center gap-1.5"><UserPlus class="h-4 w-4" :stroke-width="1.9" />Mandater un agent</span></CoreButton>
        </div>
        <DataColumns>
          <ul v-if="managed.length" :class="LIST">
            <DataListRow v-for="m in myAgents" :id="`mandate-${m.id}`" :key="m.id" :class="rowClass(m)" :title="agentName(m)" :subtitle="contactOf(m)">
              <template #lead><CoreAvatar :name="agentName(m)" :avatar-url="m.agent?.avatar_url" :size="46" /></template>
              <DataRowState v-bind="stateOf(m, propertiesOfAgent(ownProperties, m.agent_id))" />
              <template #action><CoreButton v-if="m.status === 'active' && propertiesKnown" size="sm" tone="secondary" @click="clearMessages(); assigning = m">Choisir ses biens</CoreButton></template>
              <template #menu>
                <CoreActionMenu v-if="!mandateClosed(m.status)" :label="`Actions pour ${agentName(m)}`" :items="agentMenu(m)" @select="askEnd(m)" />
                <span v-else class="hidden w-11 sm:block" />
              </template>
            </DataListRow>
          </ul>
          <ProEmptyPanel v-else :icon="Briefcase" title="Aucun agent sous mandat" text="Un agent immobilier peut gérer à votre place les biens que vous lui confiez.">
            <CoreButton @click="clearMessages(); inviting = true">Mandater un agent</CoreButton>
          </ProEmptyPanel>

          <template #side>
            <section class="rounded-card bg-green-50 p-5 sm:px-5.5">
              <h2 class="m-0 flex items-center gap-2 text-[16px] font-bold text-green-900"><Briefcase class="h-[18px] w-[18px] flex-none" :stroke-width="1.9" />Ce qu'un agent peut faire</h2>
              <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Gérer les biens que vous lui confiez, et eux seuls : baux, logements, séjours et demandes de logement. Il ne peut pas annuler un séjour payé. Pour d'autres droits, invitez-le dans votre <NuxtLink to="/pro/equipe" class="font-bold text-green-900 underline underline-offset-2">équipe</NuxtLink>.</p>
            </section>
          </template>
        </DataColumns>
      </template>

      <!-- Agent : mes mandants -->
      <ProEmptyPanel v-else-if="!isAgent" :icon="Briefcase" title="Vous êtes agent immobilier ?" text="Activez le rôle agent : propriétaires et agences pourront vous mandater avec votre e-mail.">
        <CoreButton :disabled="running === 'role'" @click="becomeAgent">{{ running === 'role' ? 'Activation…' : 'Je suis agent' }}</CoreButton>
      </ProEmptyPanel>
      <ProEmptyPanel v-else-if="!mine.length" :icon="Briefcase" title="Aucun mandat reçu" text="Donnez votre e-mail aux propriétaires et agences avec qui vous travaillez : leurs invitations arriveront ici." />
      <ul v-else :class="LIST">
        <DataListRow v-for="m in myMandators" :id="`mandate-${m.id}`" :key="m.id" :class="rowClass(m)" :title="mandatorName(m)" :subtitle="m.mandator_type === 'agency' ? 'Agence' : 'Propriétaire'">
          <template #lead><CoreAvatar :name="mandatorName(m)" :avatar-url="(m.agency ?? m.landlord)?.avatar_url" :size="46" /></template>
          <DataRowState v-bind="stateOf(m, entrusted(m))" />
          <template #action>
            <CoreButton v-if="m.status === 'pending'" size="sm" :disabled="running === m.id" @click="accept(m)">{{ running === m.id ? 'Un instant…' : 'Accepter' }}</CoreButton>
            <CoreButton v-else-if="m.status === 'active' && entrusted(m).length" size="sm" tone="secondary" @click="navigateTo('/pro/biens')">Voir les biens</CoreButton>
          </template>
          <template #menu>
            <CoreActionMenu v-if="!mandateClosed(m.status)" :label="`Actions pour ${mandatorName(m)}`" :items="mandatorMenu(m)" @select="k => askLeave(m, k)" />
            <span v-else class="hidden w-11 sm:block" />
          </template>
        </DataListRow>
      </ul>
    </template>

    <ProMandateInviteModal v-if="inviting" @close="inviting = false" @invited="onInvited" />
    <ProMandatePropertiesModal v-if="assigning" :mandate="assigning" :properties="ownProperties" :agents="agentNames" @close="assigning = null" @saved="onAssigned" @changed="load" />
    <CoreConfirmModal v-if="request" :title="request.title" :text="request.text" :confirm="request.confirm" :keep="request.keep" :tone="request.tone" :busy="busy" :error="error" @close="closeAsk" @confirm="confirm" />
  </div>
</template>
