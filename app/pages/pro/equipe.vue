<script setup lang="ts">
import { Link2, LogOut, Pencil, Plus, ShieldCheck, Trash2, UserMinus, UserPlus, Users, X } from '@lucide/vue'
import type { Membership, MyTeam, RolePreset, TeamInvitation, TeamMember, TeamRegistry } from '~/types/team'
import { ENFORCED_PERMISSIONS, expiryLabel, inviteDelivery, inviteLink, memberName, pendingRows, reinvitePayload, roleLabel } from '~/utils/team'

definePageMeta({ layout: 'pro' })

/**
 * Équipe : membres et invitations dans une seule liste, une ligne par personne. Inviter, modifier un
 * accès, un poste ou confirmer s'ouvre dans une fenêtre. `?invite=<email>` ouvre l'invitation
 * préremplie (lien « Inviter aussi dans mon équipe » d'un mandat).
 */
const route = useRoute()
const router = useRouter()
const teamApi = useTeamApi()
const propertiesApi = useLandlordPropertiesApi()
const authUser = useAuthUser()

const registry = ref<TeamRegistry | null>(null)
const team = ref<MyTeam | null>(null)
const presets = ref<RolePreset[]>([])
const properties = ref<{ id: string; name: string }[]>([])
const memberships = ref<Membership[]>([])
const state = ref<'loading' | 'error' | 'ready'>('loading')

/** L'API ne laisse inviter que les comptes propriétaire ou agence (403 sinon). */
const canManage = computed(() => ['landlord', 'agency', 'admin'].includes(authUser.value?.role ?? ''))

async function load() {
  if (!registry.value) state.value = 'loading'
  const [reg, my, pre, props, mem] = await Promise.allSettled([
    teamApi.fetchRegistry(),
    canManage.value ? teamApi.fetchMyTeam() : Promise.resolve(null),
    canManage.value ? teamApi.fetchPresets() : Promise.resolve([]),
    canManage.value ? propertiesApi.fetchMine({ limit: 100 }) : Promise.resolve(null),
    teamApi.fetchMemberships()
  ])
  if (reg.status === 'rejected') { state.value = 'error'; return }
  registry.value = reg.value
  team.value = my.status === 'fulfilled' ? my.value : null
  presets.value = pre.status === 'fulfilled' ? pre.value : []
  // Un logement sans immeuble remonte comme un bien « virtuel » (id = id du logement) : l'API le refuse ensuite à l'invitation.
  // Un bien géré pour un mandant ne se confie pas non plus à sa propre équipe.
  properties.value = props.status === 'fulfilled' && props.value ? props.value.data.filter(p => !('_virtual' in p) && !('access_via' in p)).map(p => ({ id: p.id, name: p.name })) : []
  memberships.value = mem.status === 'fulfilled' ? mem.value : []
  state.value = my.status === 'rejected' && canManage.value ? 'error' : 'ready'
}
onMounted(load)

const labels = computed(() => Object.fromEntries((registry.value?.permissions ?? []).map(p => [p.key, p.label])))
const members = computed(() => (team.value?.members ?? []).filter(m => m.status === 'active'))
const pending = computed(() => pendingRows(team.value))
const pendingCount = computed(() => pending.value.invitations.length + pending.value.pendingMembers.length)
const summary = computed(() => [
  `${members.value.length} membre${members.value.length > 1 ? 's' : ''}`,
  pendingCount.value ? `${pendingCount.value} invitation${pendingCount.value > 1 ? 's' : ''} en attente` : ''
].filter(Boolean).join(' · '))

const flash = ref('')
const { request, busy, error, ask, close: closeAsk, confirm } = useConfirmAction()

/* ---- Inviter (avec `?invite=` pour un e-mail prérempli) ---- */
const inviting = ref(false)
const inviteEmail = ref('')
function openInvite(email = '') {
  inviteEmail.value = email
  flash.value = ''
  inviting.value = true
}
function closeInvite() {
  inviting.value = false
  if (route.query.invite) {
    const { invite: _, ...rest } = route.query
    router.replace({ query: rest })
  }
}
watch(() => [route.query.invite, canManage.value] as const, ([email, manage]) => {
  if (typeof email === 'string' && email && manage) openInvite(email)
}, { immediate: true })

/* ---- Membres ---- */
const editing = ref<TeamMember | null>(null)
async function onMemberSaved() {
  if (editing.value) flash.value = `Accès de ${memberName(editing.value)} mis à jour.`
  editing.value = null
  await load()
}
function askRemove(m: TeamMember) {
  flash.value = ''
  const waiting = m.status === 'pending'
  ask({
    title: waiting ? "Annuler l'invitation ?" : `Retirer ${memberName(m)} ?`,
    text: waiting ? `${memberName(m)} ne pourra plus rejoindre votre équipe avec cette invitation.` : "Cette personne perd tout de suite l'accès à vos biens.",
    confirm: waiting ? "Annuler l'invitation" : 'Retirer',
    fallback: waiting ? "L'invitation n'a pas pu être annulée." : "Le membre n'a pas pu être retiré.",
    run: async () => {
      await teamApi.revokeMember(m.id)
      flash.value = waiting ? `Invitation de ${memberName(m)} annulée.` : `${memberName(m)} ne fait plus partie de votre équipe.`
      await load()
    }
  })
}

/* ---- Invitations : annuler, ou créer un nouveau lien ---- */
function askCancel(inv: TeamInvitation) {
  flash.value = ''
  ask({
    title: "Annuler l'invitation ?",
    text: `Le lien envoyé à ${inv.email} ne permettra plus de rejoindre l'équipe.`,
    confirm: "Annuler l'invitation",
    fallback: "L'invitation n'a pas pu être annulée.",
    run: async () => {
      await teamApi.cancelInvitation(inv.id)
      flash.value = `Invitation de ${inv.email} annulée : son lien ne fonctionne plus.`
      await load()
    }
  })
}
const freshLink = ref<{ email: string; link: string; sent: boolean } | null>(null)
/** L'ancienne invitation a été annulée mais la nouvelle a échoué : on propose de réinviter. */
const lostInvite = ref<string | null>(null)
function askRenew(inv: TeamInvitation) {
  flash.value = ''
  lostInvite.value = null
  ask({
    title: 'Créer un nouveau lien ?',
    text: `L'ancien lien de ${inv.email} cessera de fonctionner.`,
    confirm: 'Créer le lien',
    keep: 'Annuler',
    tone: 'primary',
    fallback: "Le nouveau lien n'a pas pu être créé.",
    run: async () => {
      // Pas de route de relance dans l'API : on annule, puis on réinvite à l'identique.
      await teamApi.cancelInvitation(inv.id)
      try {
        const res = await teamApi.invite(reinvitePayload(inv, presets.value))
        const sent = inviteDelivery(res) === 'sent'
        if (res.token) freshLink.value = { email: inv.email, link: inviteLink(window.location.origin, res.token), sent }
        else flash.value = `Invitation de ${inv.email} renouvelée${sent ? ' : un e-mail est parti avec le nouveau lien' : ''}.`
      } catch {
        lostInvite.value = inv.email
      }
      await load()
    }
  })
}

/* ---- Postes nommés ---- */
const presetForm = ref<{ preset: RolePreset | null } | null>(null)
async function reloadPresets() {
  presetForm.value = null
  presets.value = await teamApi.fetchPresets().catch(() => presets.value)
}
function onPresetMenu(p: RolePreset, key: string) {
  if (key === 'edit') { presetForm.value = { preset: p }; return }
  ask({
    title: `Supprimer le poste « ${p.name} » ?`,
    text: 'Les membres déjà invités gardent leurs permissions.',
    confirm: 'Supprimer',
    fallback: "Le poste n'a pas pu être supprimé.",
    run: async () => { await teamApi.deletePreset(p.id); await reloadPresets() }
  })
}

/* ---- Équipes dont je suis membre ---- */
function askLeave(m: Membership) {
  flash.value = ''
  ask({
    title: `Quitter ${m.team.name} ?`,
    text: "Vous perdez l'accès à ses biens. Il faudra une nouvelle invitation pour revenir.",
    confirm: "Quitter l'équipe",
    keep: 'Rester',
    fallback: "Vous n'avez pas pu quitter cette équipe.",
    run: async () => {
      await teamApi.leaveTeam(m.membership_id)
      flash.value = `Vous avez quitté l'équipe ${m.team.name}.`
      await load()
    }
  })
}
function ownerName(m: Membership) {
  return `${m.team.owner.first_name ?? ''} ${m.team.owner.last_name ?? ''}`.trim() || 'le propriétaire'
}
function allowed(m: Membership) {
  return m.permissions.map(k => ENFORCED_PERMISSIONS[k]).filter(Boolean).join(', ') || 'consulter seulement'
}
function propertyList(list: { name: string }[]) {
  return list.length ? list.map(p => p.name).join(', ') : 'aucun bien confié'
}
const LIST = 'm-0 list-none rounded-card bg-white px-4 py-1 shadow-soft sm:px-5.5'
</script>

<template>
  <div class="animate-[im-fade_.3s_ease_backwards]">
    <div v-if="state === 'loading'" class="flex flex-col gap-3">
      <DataSkeletonCard v-for="i in 3" :key="i" :height="72" :lines="1" />
    </div>
    <FeedbackAlertBanner v-else-if="state === 'error'" tone="danger">
      Impossible de charger votre équipe pour le moment.
      <button type="button" class="ml-2 font-bold underline" @click="load">Réessayer</button>
    </FeedbackAlertBanner>

    <template v-else-if="registry">
      <p v-if="flash" class="mb-4.5 mt-0 rounded-md border border-ok-border bg-ok-bg px-3.5 py-2.5 text-[14px] font-semibold text-green-900" role="status">{{ flash }}</p>
      <div v-if="lostInvite" class="mb-4.5 flex flex-wrap items-center gap-2.5 rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5">
        <p class="m-0 min-w-0 flex-1 basis-[200px] text-[14px] font-semibold text-danger-fg-deep">L'ancienne invitation de {{ lostInvite }} est annulée, mais la nouvelle n'a pas pu être créée.</p>
        <CoreButton size="sm" tone="secondary" @click="openInvite(lostInvite); lostInvite = null">Inviter à nouveau</CoreButton>
      </div>

      <template v-if="canManage">
        <div v-if="members.length || pendingCount" class="mb-4.5 flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="m-0 text-[17px] font-bold [overflow-wrap:anywhere]">{{ team?.team?.name ?? 'Votre équipe' }}</p>
            <p class="mb-0 mt-0.5 text-[15px] text-[var(--text-muted)]">{{ summary }}</p>
          </div>
          <CoreButton @click="openInvite()"><span class="inline-flex items-center gap-1.5"><UserPlus class="h-4 w-4" :stroke-width="1.9" />Inviter un membre</span></CoreButton>
        </div>

        <DataColumns>
          <ul v-if="members.length || pendingCount" :class="LIST">
            <DataListRow v-for="m in members" :key="m.id" :title="memberName(m)" :subtitle="roleLabel(registry, m.role_preset, m.custom_preset_name)">
              <template #lead><CoreAvatar :name="memberName(m)" :avatar-url="m.avatar_url" :size="46" /></template>
              <DataRowState :text="`${m.properties.length} bien${m.properties.length > 1 ? 's' : ''} confié${m.properties.length > 1 ? 's' : ''}`" :detail="m.properties.length ? propertyList(m.properties) : undefined" />
              <template #action><CoreButton size="sm" tone="secondary" @click="editing = m; flash = ''">Modifier l'accès</CoreButton></template>
              <template #menu><CoreActionMenu :label="`Actions pour ${memberName(m)}`" :items="[{ key: 'remove', label: 'Retirer de l\'équipe', icon: UserMinus, danger: true }]" @select="askRemove(m)" /></template>
            </DataListRow>
            <DataListRow v-for="i in pending.invitations" :key="i.id" :title="i.email" :subtitle="roleLabel(registry, i.role_preset, i.custom_preset_name)">
              <template #lead><CoreAvatar :name="i.email" :size="46" /></template>
              <DataRowState :tone="expiryLabel(i.expires_at).expired ? 'neutral' : 'warn'" :text="expiryLabel(i.expires_at).expired ? 'Invitation expirée' : 'Invitation en attente'" :detail="expiryLabel(i.expires_at).expired ? undefined : expiryLabel(i.expires_at).text" />
              <template #action><CoreButton size="sm" tone="secondary" @click="askRenew(i)"><span class="inline-flex items-center gap-1.5"><Link2 class="h-4 w-4" :stroke-width="1.9" />Nouveau lien</span></CoreButton></template>
              <template #menu><CoreActionMenu :label="`Actions pour ${i.email}`" :items="[{ key: 'cancel', label: 'Annuler l\'invitation', icon: X, danger: true }]" @select="askCancel(i)" /></template>
            </DataListRow>
            <!-- Comptes invités avant l'arrivée des liens : on ne peut que les annuler. -->
            <DataListRow v-for="m in pending.pendingMembers" :key="m.id" :title="memberName(m)" :subtitle="roleLabel(registry, m.role_preset, m.custom_preset_name)">
              <template #lead><CoreAvatar :name="memberName(m)" :avatar-url="m.avatar_url" :size="46" /></template>
              <template #note><p class="mb-0 mt-1 text-[14px] text-[var(--text-faint)]">Pour envoyer un lien, annulez puis invitez à nouveau.</p></template>
              <DataRowState tone="warn" text="Invitation en attente" />
              <template #menu><CoreActionMenu :label="`Actions pour ${memberName(m)}`" :items="[{ key: 'cancel', label: 'Annuler l\'invitation', icon: X, danger: true }]" @select="askRemove(m)" /></template>
            </DataListRow>
          </ul>
          <ProEmptyPanel v-else :icon="Users" title="Vous n'avez pas encore d'équipe" text="Invitez un gestionnaire, un comptable… : chacun n'agit que sur les biens que vous lui confiez.">
            <CoreButton @click="openInvite()">Inviter un membre</CoreButton>
          </ProEmptyPanel>

          <template #side>
            <section class="rounded-card bg-white px-4 pb-1 pt-5 shadow-soft sm:px-5.5">
              <div class="flex items-center justify-between gap-2">
                <h2 class="m-0 text-[16px] font-bold">Vos postes</h2>
                <button type="button" class="inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-green-700" @click="presetForm = { preset: null }"><Plus class="h-4 w-4" :stroke-width="2.2" />Nouveau poste</button>
              </div>
              <p class="mb-1 mt-0 text-[14px] text-[var(--text-muted)]">Des permissions toutes prêtes pour vos prochaines invitations.</p>
              <ul v-if="presets.length" class="m-0 list-none p-0">
                <DataListRow v-for="p in presets" :key="p.id" :title="p.name" :subtitle="p.permissions.map(k => labels[k] ?? k).join(', ')">
                  <template #menu><CoreActionMenu :label="`Actions pour le poste ${p.name}`" :items="[{ key: 'edit', label: 'Modifier', icon: Pencil }, { key: 'delete', label: 'Supprimer', icon: Trash2, danger: true }]" @select="k => onPresetMenu(p, k)" /></template>
                </DataListRow>
              </ul>
              <p v-else class="mb-4 mt-2 text-[15px] text-[var(--text-muted)]">Aucun poste pour l'instant.</p>
            </section>

            <section class="rounded-card bg-green-50 p-5 sm:px-5.5">
              <h2 class="m-0 flex items-center gap-2 text-[16px] font-bold text-green-900"><ShieldCheck class="h-[18px] w-[18px] flex-none" :stroke-width="1.9" />Ce qu'un membre peut faire</h2>
              <p class="mb-0 mt-1.5 text-[15px] leading-[1.55] text-green-800">Il n'agit que sur les biens que vous lui confiez, selon les permissions cochées. Celles marquées d'un astérisque n'ont pas encore d'effet.</p>
            </section>
          </template>
        </DataColumns>
      </template>

      <!-- Équipes dont je suis membre -->
      <section v-if="memberships.length || !canManage" :class="canManage ? 'mt-7' : ''">
        <h2 class="mb-3 mt-0 text-[17px] font-bold">Équipes dont vous êtes membre</h2>
        <ul v-if="memberships.length" :class="LIST">
          <DataListRow v-for="m in memberships" :key="m.membership_id" :title="m.team.name" :subtitle="`${ownerName(m)} · ${roleLabel(registry, m.role_preset)}`">
            <template #lead><CoreAvatar :name="m.team.name" :size="46" /></template>
            <template #note><p class="mb-0 mt-1 text-[14px] text-[var(--text-faint)]">Vous pouvez : {{ allowed(m) }}.</p></template>
            <DataRowState :text="`${m.properties.length} bien${m.properties.length > 1 ? 's' : ''} confié${m.properties.length > 1 ? 's' : ''}`" :detail="m.properties.length ? propertyList(m.properties) : undefined" />
            <template #menu><CoreActionMenu :label="`Actions pour ${m.team.name}`" :items="[{ key: 'leave', label: 'Quitter l\'équipe', icon: LogOut, danger: true }]" @select="askLeave(m)" /></template>
          </DataListRow>
        </ul>
        <ProEmptyPanel v-else :icon="Users" title="Aucune équipe" text="Un propriétaire ou une agence vous envoie un lien d'invitation : ouvrez-le pour rejoindre son équipe." />
      </section>

      <ProInviteModal v-if="inviting" :registry="registry" :team="team" :presets="presets" :properties="properties" :initial-email="inviteEmail" @close="closeInvite" @invited="load" />
      <ProMemberModal v-if="editing" :member="editing" :registry="registry" :properties="properties" @close="editing = null" @saved="onMemberSaved" />
      <ProPresetModal v-if="presetForm" :preset="presetForm.preset" :registry="registry" @close="presetForm = null" @saved="reloadPresets" />
    </template>

    <CoreModal v-if="freshLink" open title="Nouveau lien créé" width="520px" dirty @close="freshLink = null">
      <p class="mb-3.5 mt-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">{{ freshLink.sent ? `Un e-mail est parti vers ${freshLink.email} avec ce lien. Vous pouvez aussi le transmettre vous-même.` : `Transmettez ce lien à ${freshLink.email} (WhatsApp, SMS…) : aucun e-mail n'a pu partir.` }}</p>
      <ProInviteLinkBox :link="freshLink.link" />
      <p class="mb-0 mt-2.5 text-[14px] text-[var(--text-faint)]">Il ne sera plus affiché après fermeture.</p>
      <template #footer><div class="flex justify-end"><CoreButton @click="freshLink = null">Terminé</CoreButton></div></template>
    </CoreModal>
    <CoreConfirmModal v-if="request" :title="request.title" :text="request.text" :confirm="request.confirm" :keep="request.keep" :tone="request.tone" :busy="busy" :error="error" @close="closeAsk" @confirm="confirm" />
  </div>
</template>
