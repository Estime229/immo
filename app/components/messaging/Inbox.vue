<script setup lang="ts">
/**
 * Messagerie commune aux trois espaces (Lot 54 pour pro et artisan, Lot 55 :
 * le locataire avait sa propre copie). Lot 55 : rafraîchissement automatique
 * (rien n'arrivait sans recharger la page), messages plus anciens au-delà de
 * 50, réactions, réponse citée et pièces jointes — tous gérés par l'API
 * sans écran jusqu'ici.
 * La conversation ouverte est dans l'URL (`?conversation=`) : sur téléphone, « retour » ramène à la liste.
 */
import { ArrowLeft, ArrowUp, MessageSquare, Paperclip, Reply, SmilePlus, X } from '@lucide/vue'
import type { ConversationSummary, MessageItem } from '~/types/messaging'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { attachmentKind, dayLabel, dayStarts, mergeMessages, myReaction, newIncoming, QUICK_REACTIONS, quoteExcerpt, reactionChips, threadTime, validateAttachment } from '~/utils/messaging'
import { frTime } from '~/utils/dates'

const props = defineProps<{ space: 'locataire' | 'pro' | 'artisan' }>()

const messagingApi = useMessagingApi()
const currentUser = useAuthUser()
const unread = useUnreadMessages()
const me = computed(() => currentUser.value?.id)

const route = useRoute()
const router = useRouter()
const block = useFetchBlock(() => messagingApi.fetchConversations())
const wanted = computed(() => (typeof route.query.conversation === 'string' ? route.query.conversation : ''))
const activeId = ref<string | null>(null)
const activeConversation = computed(() => block.items.value.find(c => c.id === activeId.value) ?? null)
/** Téléphone : la conversation demandée par l'URL, sinon la liste. */
const mobileView = computed(() => (wanted.value && wanted.value === activeId.value ? 'chat' : 'list'))
const query = ref('')

/** Lien direct ?conversation= (visite, séjour, bail, signalement…) ; sinon la première conversation, sur grand écran. */
async function loadThreads() {
  await block.load()
  const match = block.items.value.find(c => c.id === wanted.value)
  const first = match ?? (window.matchMedia('(min-width: 1024px)').matches ? block.items.value[0] : undefined)
  if (first) await pickThread(first)
}
onMounted(loadThreads)
watch(wanted, (id) => {
  const c = id && id !== activeId.value ? block.items.value.find(x => x.id === id) : undefined
  if (c) void pickThread(c)
  // Retour à la liste, sur téléphone : la conversation n'est plus à l'écran, ses nouveaux messages ne sont donc plus « lus ».
  if (!id && !window.matchMedia('(min-width: 1024px)').matches) closeThread()
})

/** Sur téléphone, une entrée d'historique (« retour » = la liste) ; sur grand écran, l'adresse suit sans en ajouter. */
const openedHere = ref(false)
function openThread(c: ConversationSummary) {
  const to = { query: { ...route.query, conversation: c.id } }
  if (window.matchMedia('(min-width: 1024px)').matches) { void router.replace(to) } else { openedHere.value = true; void router.push(to) }
  if (c.id !== activeId.value) void pickThread(c)
}
function backToList() {
  if (openedHere.value) { openedHere.value = false; router.back(); return }
  const { conversation: _, ...rest } = route.query
  void router.replace({ query: rest })
}

const ROLE_LABEL: Record<string, string> = { tenant: 'Locataire', landlord: 'Propriétaire', agent: 'Agent', agency: 'Agence', artisan: 'Artisan', admin: 'Admin' }

function otherParticipant(c: ConversationSummary) {
  return c.participants.find(p => p.user_id !== me.value) ?? null
}
function threadName(c: ConversationSummary) {
  const p = otherParticipant(c)
  const name = p ? `${p.user.first_name ?? ''} ${p.user.last_name ?? ''}`.trim() : ''
  // Compte sans nom renseigné : son rôle plutôt qu'un « Conversation » anonyme.
  return name || (p?.role ? ROLE_LABEL[p.role] : '') || 'Conversation'
}
function threadRoleLabel(c: ConversationSummary) {
  const role = otherParticipant(c)?.role
  return role ? (ROLE_LABEL[role] ?? role) : ''
}
function threadSubject(c: ConversationSummary) {
  return c.unit?.name ?? c.property?.name ?? ''
}
function senderName(senderId: string) {
  if (senderId === me.value) return 'Vous'
  const p = activeConversation.value?.participants.find(x => x.user_id === senderId)
  return (p?.user.first_name ?? '').trim() || (p?.role ? ROLE_LABEL[p.role] : '') || 'Correspondant'
}

/** Fiche du logement dont on parle ; l'artisan n'y a pas accès. */
const subjectLink = computed(() => {
  const id = activeConversation.value?.property?.id
  if (!id || props.space === 'artisan') return null
  return props.space === 'pro' ? `/pro/biens/fiche?id=${id}` : `/biens/${id}`
})

/** La recherche n'aide qu'à partir de quelques conversations. */
const searchable = computed(() => block.items.value.length > 5)
const filteredThreads = computed(() => {
  const q = query.value.trim().toLowerCase()
  return block.items.value.filter(c => !q || threadName(c).toLowerCase().includes(q) || threadSubject(c).toLowerCase().includes(q))
})

function lastMessagePreview(c: ConversationSummary) {
  const m = c.last_message
  if (!m) return 'Aucun message'
  const prefix = m.sender?.id === me.value ? 'Vous : ' : ''
  return prefix + quoteExcerpt(m, 80)
}

/* ---- Messages du fil actif ---- */
const messages = ref<MessageItem[]>([])
/** Messages au-dessus desquels la date s'affiche. */
const newDays = computed(() => dayStarts(messages.value))
const messagesState = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
const loadedPages = ref(1)
const totalPages = ref(1)
const loadingOlder = ref(false)
const scroller = ref<HTMLElement | null>(null)

function scrollToBottom() {
  nextTick(() => { if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight })
}
function nearBottom() {
  const el = scroller.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120
}

async function markReadIfNeeded(c: ConversationSummary) {
  if (!c.unread_count) return
  try {
    await messagingApi.markRead(c.id)
    c.unread_count = 0
    unread.refresh()
  } catch {
    // Sans conséquence : le compteur se corrigera au prochain passage.
  }
}

/** Un brouillon reste avec sa conversation : il ne part pas à une autre personne. */
const drafts = new Map<string, string>()
function closeThread() {
  if (activeId.value) drafts.set(activeId.value, draft.value)
  activeId.value = null
}
async function pickThread(c: ConversationSummary) {
  if (activeId.value !== c.id) {
    closeThread()
    draft.value = drafts.get(c.id) ?? ''
  }
  activeId.value = c.id
  messagesState.value = 'loading'
  replyTo.value = null
  pickerFor.value = null
  sendError.value = ''
  try {
    // Page 1 = les messages les plus récents (vérifié en live, Lot 55).
    const page = await messagingApi.fetchMessages(c.id)
    if (activeId.value !== c.id) return
    messages.value = mergeMessages([], page.data)
    loadedPages.value = 1
    totalPages.value = page.totalPages || 1
    messagesState.value = 'success'
    scrollToBottom()
    await markReadIfNeeded(c)
  } catch {
    messagesState.value = 'error'
  }
}

async function loadOlder() {
  const c = activeConversation.value
  if (!c || loadedPages.value >= totalPages.value) return
  loadingOlder.value = true
  const el = scroller.value
  const before = el?.scrollHeight ?? 0
  try {
    const page = await messagingApi.fetchMessages(c.id, loadedPages.value + 1)
    messages.value = mergeMessages(messages.value, page.data)
    loadedPages.value++
    totalPages.value = page.totalPages || totalPages.value
    // Garde la position de lecture : le contenu ajouté au-dessus ne fait pas sauter l'écran.
    nextTick(() => { if (el) el.scrollTop += el.scrollHeight - before })
  } finally {
    loadingOlder.value = false
  }
}

/* ---- Rafraîchissement : fil actif toutes les 7 s, liste toutes les 20 s, onglet visible seulement ---- */
async function refreshActive() {
  const c = activeConversation.value
  if (!c || messagesState.value !== 'success') return
  try {
    const page = await messagingApi.fetchMessages(c.id)
    if (activeId.value !== c.id) return
    const incoming = newIncoming(messages.value, page.data, me.value)
    const stick = nearBottom()
    messages.value = mergeMessages(messages.value, page.data)
    totalPages.value = Math.max(totalPages.value, page.totalPages || 1)
    if (incoming) {
      if (stick) scrollToBottom()
      await messagingApi.markRead(c.id).catch(() => {})
      unread.refresh()
    }
  } catch {
    // Silencieux : le prochain passage réessaiera.
  }
}
async function refreshList() {
  try {
    const fresh = await messagingApi.fetchConversations()
    // La conversation ouverte est lue au fil de l'eau : pas de pastille dessus.
    for (const c of fresh) if (c.id === activeId.value) c.unread_count = 0
    block.items.value = fresh
  } catch {
    // idem
  }
}
let activeTimer: ReturnType<typeof setInterval> | null = null
let listTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  activeTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshActive() }, 7000)
  listTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshList() }, 20000)
})
onBeforeUnmount(() => {
  if (activeTimer) clearInterval(activeTimer)
  if (listTimer) clearInterval(listTimer)
})

/* ---- Envoi ---- */
const draft = ref('')
const sending = ref(false)
const sendError = ref('')
const replyTo = ref<MessageItem | null>(null)
const field = ref<HTMLTextAreaElement | null>(null)
/** Débuts de réponse : ils remplissent le champ, rien ne part sans « Envoyer ». Masqués dès qu'on écrit. */
const QUICK_REPLIES = ['Bonjour, merci pour votre message.', 'Je reviens vers vous rapidement.', 'Pouvez-vous préciser ?']
const showQuickReplies = computed(() => props.space !== 'locataire' && !draft.value)
function insertReply(text: string) {
  draft.value = `${text} `
  nextTick(() => field.value?.focus())
}

function afterSend(sent: MessageItem) {
  messages.value = mergeMessages(messages.value, [sent])
  replyTo.value = null
  scrollToBottom()
  const c = activeConversation.value
  if (c) {
    c.last_message = { id: sent.id, content: sent.content, type: sent.type, created_at: sent.created_at, sender: sent.sender }
    c.updated_at = sent.created_at
    // Remonte la conversation en tête, comme le fait l'API au prochain chargement.
    block.items.value = [c, ...block.items.value.filter(x => x.id !== c.id)]
  }
}

async function send() {
  const typed = draft.value
  const content = typed.trim()
  const c = activeConversation.value
  if (!content || !c || sending.value || c.status !== 'active') return
  if (content.length > 5000) { sendError.value = 'Message trop long : 5 000 caractères au maximum.'; return }
  sending.value = true
  sendError.value = ''
  try {
    const sent = await messagingApi.sendMessage(c.id, replyTo.value ? { content, reply_to_id: replyTo.value.id } : content)
    // Ce qui a été écrit pendant l'envoi reste.
    if (activeId.value !== c.id) { drafts.delete(c.id); return }
    if (draft.value === typed) draft.value = ''
    afterSend(sent)
  } catch (e) {
    sendError.value = e instanceof ApiRequestError ? errorText(e.mapped, "L'envoi a échoué.") : "L'envoi a échoué."
  } finally {
    sending.value = false
  }
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send()
  }
}

/* ---- Pièce jointe : dépôt, puis message image/document ---- */
const uploading = ref(false)
async function attach(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const c = activeConversation.value
  if (!file || !c) return
  const invalid = validateAttachment(file)
  if (invalid) { sendError.value = invalid; return }
  uploading.value = true
  sendError.value = ''
  try {
    const kind = attachmentKind(file)
    const up = await messagingApi.uploadAttachment(file, kind)
    const sent = await messagingApi.sendMessage(c.id, {
      content: file.name,
      type: kind,
      metadata: { file_url: up.url, file_name: file.name },
      ...(replyTo.value ? { reply_to_id: replyTo.value.id } : {})
    })
    if (activeId.value === c.id) afterSend(sent)
  } catch (err) {
    sendError.value = err instanceof ApiRequestError ? errorText(err.mapped, "La pièce jointe n'a pas pu être envoyée.") : "La pièce jointe n'a pas pu être envoyée."
  } finally {
    uploading.value = false
  }
}

/* ---- Réactions : une par personne, en poser une autre remplace la précédente ---- */
const pickerFor = ref<string | null>(null)
async function toggleReaction(m: MessageItem, emoji: string) {
  pickerFor.value = null
  const mine = myReaction(m.reactions, me.value)
  try {
    const res = mine === emoji ? await messagingApi.unreact(m.id) : await messagingApi.react(m.id, emoji)
    // Remplacé, pas modifié en place : après une fusion (page précédente, sondage) la mutation n'était plus rendue.
    messages.value = messages.value.map(x => (x.id === m.id ? { ...x, reactions: res.reactions ?? [] } : x))
  } catch (e) {
    sendError.value = e instanceof ApiRequestError ? errorText(e.mapped, "La réaction n'a pas pu être enregistrée.") : "La réaction n'a pas pu être enregistrée."
  }
}
function startReply(m: MessageItem) {
  replyTo.value = m
  pickerFor.value = null
  nextTick(() => field.value?.focus())
}
/** Au doigt, pas de survol : toucher un message ouvre ses actions. */
function onBubble(m: MessageItem) {
  if (window.matchMedia('(hover: none)').matches) pickerFor.value = pickerFor.value === m.id ? null : m.id
}

/** Aucune conversation : l'écran vide commun (audit Airbnb, D6) plutôt qu'une boîte vide à deux colonnes. */
const EMPTY_TEXT: Record<typeof props.space, string> = {
  locataire: "Écrivez à un propriétaire depuis une annonce, une visite ou votre bail : la conversation s'ouvrira ici.",
  pro: 'Les messages des locataires et des candidats apparaîtront ici.',
  artisan: 'Les messages des propriétaires apparaîtront ici.'
}

const STATUS_NOTE: Record<string, string> = {
  archived: 'Cette conversation est archivée : vous ne pouvez plus y écrire.',
  closed: 'Cette conversation est fermée : vous ne pouvez plus y écrire.'
}
</script>

<template>
  <!-- Une conversation arrivée par le rafraîchissement automatique remplit `items` : la boîte réapparaît. -->
  <FeedbackEmptyState
    v-if="block.state.value === 'empty' && !block.items.value.length"
    :icon="MessageSquare"
    title="Aucune conversation pour l'instant"
    :description="EMPTY_TEXT[space]"
    :action-label="space === 'locataire' ? 'Trouver un logement' : undefined"
    :to="space === 'locataire' ? '/recherche' : undefined"
    :suggest="space === 'locataire'"
  />
  <div
    v-else
    class="grid h-[calc(100dvh-120px-var(--mobile-tabbar-space))] min-h-[420px] animate-[im-fade_.3s_ease_backwards] grid-cols-1 overflow-hidden rounded-card bg-white shadow-soft lg:h-[calc(100vh-var(--inbox-offset,190px))] lg:min-h-[520px] lg:grid-cols-[340px_1fr]"
  >
    <div class="min-h-0 flex-col border-r border-sand-200 lg:flex" :class="mobileView === 'chat' ? 'hidden' : 'flex'">
      <div v-if="searchable" class="p-3 pb-1">
        <input v-model="query" placeholder="Rechercher un nom, un logement" aria-label="Rechercher une conversation" class="h-11 w-full rounded-pill border border-[var(--border-default)] bg-[var(--surface-input)] px-4 text-[16px] outline-none">
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto p-2">
        <p v-if="block.state.value === 'loading'" class="px-3 py-4 text-[15px] text-[var(--text-muted)]">Chargement…</p>
        <p v-else-if="block.state.value === 'error'" class="px-3 py-4 text-[15px] text-danger-fg">
          Impossible de charger vos conversations.
          <button type="button" class="ml-1 font-bold underline" @click="loadThreads">Réessayer</button>
        </p>
        <p v-else-if="!filteredThreads.length" class="px-3 py-4 text-[15px] text-[var(--text-muted)]">Aucune conversation ne correspond.</p>
        <button
          v-for="c in filteredThreads"
          :key="c.id"
          type="button"
          class="flex w-full gap-3 rounded-xl p-3 text-left"
          :class="c.id === activeId ? 'lg:bg-green-50' : 'hover:bg-sand-50'"
          :aria-current="c.id === activeId ? 'true' : undefined"
          data-testid="thread"
          @click="openThread(c)"
        >
          <CoreAvatar :name="threadName(c)" :avatar-url="otherParticipant(c)?.user.avatar_url" :size="46" />
          <span class="min-w-0 flex-1">
            <span class="flex items-baseline justify-between gap-2">
              <span class="truncate text-[16px] font-bold">{{ threadName(c) }}</span>
              <span class="flex-none text-[13px]" :class="c.unread_count ? 'font-bold text-green-700' : 'text-[var(--text-faint)]'">{{ threadTime(c.last_message?.created_at ?? c.updated_at) }}</span>
            </span>
            <span class="mt-0.5 block truncate text-[14px] text-[var(--text-muted)]">{{ [threadRoleLabel(c), threadSubject(c)].filter(Boolean).join(' · ') }}</span>
            <span class="mt-0.5 flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-[14px]" :class="c.unread_count ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-faint)]'">{{ lastMessagePreview(c) }}</span>
              <span v-if="c.unread_count" class="grid h-5 min-w-5 flex-none place-items-center rounded-pill bg-clay-500 px-1 text-[12px] font-black text-white">{{ c.unread_count }}<span class="sr-only"> non lus</span></span>
            </span>
          </span>
        </button>
      </div>
    </div>

    <div v-if="!activeConversation" class="hidden min-w-0 flex-1 place-items-center lg:grid">
      <p class="text-[15px] text-[var(--text-muted)]">Choisissez une conversation.</p>
    </div>

    <div v-else class="min-h-0 min-w-0 flex-col lg:flex" :class="mobileView === 'list' ? 'hidden' : 'flex'">
      <div class="flex items-center gap-3 border-b border-sand-200 px-3 py-3 sm:px-5.5">
        <button type="button" class="grid h-11 w-11 flex-none place-items-center rounded-pill hover:bg-sand-100 lg:hidden" aria-label="Retour aux conversations" @click="backToList"><ArrowLeft class="h-5 w-5" :stroke-width="2" /></button>
        <CoreAvatar :name="threadName(activeConversation)" :avatar-url="otherParticipant(activeConversation)?.user.avatar_url" :size="42" />
        <div class="min-w-0 flex-1">
          <h2 class="m-0 truncate text-[16px] font-bold">{{ threadName(activeConversation) }}</h2>
          <p class="mb-0 mt-0.5 truncate text-[14px] text-[var(--text-muted)]">{{ threadRoleLabel(activeConversation) }}<template v-if="threadSubject(activeConversation)"><template v-if="threadRoleLabel(activeConversation)"> · </template><NuxtLink v-if="subjectLink" :to="subjectLink" class="font-semibold text-green-700">{{ threadSubject(activeConversation) }}</NuxtLink><template v-else>{{ threadSubject(activeConversation) }}</template></template></p>
        </div>
      </div>

      <div ref="scroller" class="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[var(--surface-input)] p-4 sm:p-5.5" data-testid="messages">
        <p v-if="messagesState === 'loading'" class="text-center text-[15px] text-[var(--text-muted)]">Chargement…</p>
        <p v-else-if="messagesState === 'error'" class="text-center text-[15px] text-danger-fg">
          Impossible de charger les messages.
          <button type="button" class="ml-1 font-bold underline" @click="pickThread(activeConversation)">Réessayer</button>
        </p>
        <template v-else>
          <div v-if="loadedPages < totalPages" class="text-center">
            <button type="button" class="min-h-11 rounded-pill border border-[var(--border-default)] bg-white px-4 text-[14px] font-bold disabled:opacity-60" :disabled="loadingOlder" @click="loadOlder">{{ loadingOlder ? 'Chargement…' : 'Messages précédents' }}</button>
          </div>
          <template v-for="m in messages" :key="m.id">
            <p v-if="newDays.has(m.id)" class="mb-0 pt-2 text-center text-[13px] font-semibold text-[var(--text-faint)] first-letter:uppercase">{{ dayLabel(m.created_at) }}</p>
            <p v-if="m.type === 'system'" class="mx-auto mb-0 text-center text-[14px] text-[var(--text-muted)]" data-testid="message">{{ m.content }}</p>
            <div v-else class="group flex flex-col" :class="m.sender_id === me ? 'items-end' : 'items-start'" data-testid="message">
              <p v-if="m.reply_to" class="mb-1 max-w-[min(80%,560px)] rounded-md border-l-[3px] border-green-600 bg-white px-3 py-1.5 text-[14px] text-[var(--text-muted)] [overflow-wrap:anywhere]">
                <span class="font-bold">{{ senderName(m.reply_to.sender_id) }}</span> · {{ quoteExcerpt(m.reply_to) }}
              </p>
              <div class="flex max-w-full items-center gap-1" :class="m.sender_id === me ? 'flex-row-reverse' : ''">
                <div
                  v-if="m.type === 'text'"
                  class="max-w-[min(80vw,560px)] whitespace-pre-wrap px-4 py-2.5 text-[16px] leading-[1.5] [overflow-wrap:anywhere]"
                  :class="m.sender_id === me ? 'rounded-[18px_18px_5px_18px] bg-green-700 text-white' : 'rounded-[18px_18px_18px_5px] border border-[var(--border-subtle)] bg-white text-[var(--text-primary)]'"
                  @click="onBubble(m)"
                >{{ m.content }}</div>
                <MessagingAttachment v-else :message="m" class="min-w-0" />
                <button type="button" class="grid h-9 w-9 flex-none place-items-center rounded-pill text-[var(--text-faint)] opacity-0 hover:bg-sand-200 focus-visible:opacity-100 group-hover:opacity-100" :class="pickerFor === m.id ? 'opacity-100' : ''" aria-label="Réagir ou répondre" :aria-expanded="pickerFor === m.id" @click="pickerFor = pickerFor === m.id ? null : m.id"><SmilePlus class="h-[18px] w-[18px]" :stroke-width="1.9" /></button>
              </div>
              <div v-if="pickerFor === m.id" class="mt-1 flex items-center rounded-pill border border-[var(--border-subtle)] bg-white p-1 shadow-soft">
                <button v-for="e in QUICK_REACTIONS" :key="e" type="button" class="grid h-9 w-9 place-items-center rounded-pill text-[18px] hover:bg-sand-100" :class="myReaction(m.reactions, me) === e ? 'bg-green-50' : ''" :aria-label="`Réagir ${e}`" :aria-pressed="myReaction(m.reactions, me) === e" @click="toggleReaction(m, e)">{{ e }}</button>
                <button v-if="activeConversation.status === 'active'" type="button" class="ml-1 grid h-9 w-9 place-items-center rounded-pill border-l border-sand-200 text-[var(--text-secondary)] hover:bg-sand-100" aria-label="Répondre" @click="startReply(m)"><Reply class="h-[18px] w-[18px]" :stroke-width="1.9" /></button>
              </div>
              <div class="mt-1 flex items-center gap-1.5">
                <button
                  v-for="chip in reactionChips(m.reactions, me)"
                  :key="chip.emoji"
                  type="button"
                  class="rounded-pill border px-2 py-0.5 text-[13px]"
                  :class="chip.mine ? 'border-green-600 bg-green-50' : 'border-[var(--border-subtle)] bg-white'"
                  :title="chip.mine ? 'Retirer ma réaction' : 'Réagir pareil'"
                  @click="toggleReaction(m, chip.emoji)"
                >{{ chip.emoji }}<template v-if="chip.count > 1">&nbsp;{{ chip.count }}</template></button>
                <span class="text-[13px] text-[var(--text-faint)]">{{ frTime(m.created_at) }}</span>
              </div>
            </div>
          </template>
          <p v-if="!messages.length" class="text-center text-[15px] text-[var(--text-muted)]">Aucun message pour l'instant.</p>
        </template>
      </div>

      <div v-if="activeConversation.status !== 'active'" class="border-t border-sand-200 px-5.5 py-4 text-center text-[15px] text-[var(--text-muted)]">
        {{ STATUS_NOTE[activeConversation.status] }}
      </div>
      <div v-else class="border-t border-sand-200 px-3 py-3 sm:px-5.5">
        <p v-if="sendError" class="mb-2 mt-0 text-[14px] font-semibold text-danger-fg" role="alert">{{ sendError }}</p>
        <div v-if="replyTo" class="mb-2 flex items-center gap-2 rounded-md border-l-[3px] border-green-600 bg-[var(--surface-page)] pl-3 text-[14px] text-[var(--text-muted)]">
          <span class="min-w-0 flex-1 truncate">Réponse à <strong>{{ senderName(replyTo.sender_id) }}</strong> · {{ quoteExcerpt(replyTo) }}</span>
          <button type="button" class="grid h-11 w-11 flex-none place-items-center" aria-label="Annuler la réponse" @click="replyTo = null"><X class="h-4 w-4" :stroke-width="2" /></button>
        </div>
        <div v-if="showQuickReplies" class="mb-2.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          <button v-for="q in QUICK_REPLIES" :key="q" type="button" class="min-h-9 flex-none rounded-pill border border-[var(--border-default)] bg-white px-3.5 text-[14px] font-semibold text-[var(--text-secondary)] hover:bg-sand-50" @click="insertReply(q)">{{ q }}</button>
        </div>
        <div class="flex items-end gap-1.5">
          <label class="grid h-[46px] w-[46px] flex-none cursor-pointer place-items-center rounded-pill text-[var(--text-secondary)] hover:bg-sand-100 has-focus-visible:outline-2" :class="uploading ? 'animate-pulse' : ''" title="Joindre une photo ou un PDF">
            <Paperclip class="h-5 w-5" :stroke-width="1.9" aria-hidden="true" />
            <input type="file" accept="image/*,application/pdf" class="sr-only" :disabled="uploading" aria-label="Joindre une photo ou un PDF" @change="attach">
          </label>
          <textarea
            ref="field"
            v-model="draft"
            rows="1"
            maxlength="5000"
            :placeholder="uploading ? 'Envoi du fichier…' : 'Écrire un message'"
            aria-label="Message"
            class="field-sizing-content max-h-[140px] min-h-[46px] min-w-0 flex-1 resize-none rounded-[23px] border border-[var(--border-default)] bg-[var(--surface-input)] px-4.5 py-[10px] text-[16px] leading-[1.5] outline-none"
            @keydown="onKeydown"
          />
          <button type="button" class="grid h-[46px] w-[46px] flex-none place-items-center rounded-pill bg-green-700 text-white disabled:opacity-40" aria-label="Envoyer" :disabled="sending || !draft.trim()" @click="send"><ArrowUp class="h-5 w-5" :stroke-width="2.2" /></button>
        </div>
      </div>
    </div>
  </div>
</template>
