<script setup lang="ts">
import type { NotificationChannel } from '~/types/profile'

/** Canaux de notification : des interrupteurs, qui s'appliquent aussitôt. Pas de « push » : aucun service d'envoi n'est branché. */
defineProps<{ block: ReturnType<typeof useNotificationPrefs>; emailHint: string }>()
</script>

<template>
  <AccountSection name="notifications" title="Notifications" hint="Chaque réglage s'applique aussitôt.">
    <div v-if="block.state.value === 'loading' || block.state.value === 'idle'" class="py-4"><DataSkeletonCard :height="100" :lines="0" /></div>
    <p v-else-if="block.state.value === 'error'" class="mb-0 py-4 text-[15px] text-[var(--text-muted)]">Vos réglages ne sont pas disponibles pour le moment.</p>
    <template v-else-if="block.prefs.value">
      <div v-for="c in ([{ key: 'email', label: 'E-mail', hint: emailHint }, { key: 'sms', label: 'SMS', hint: 'Alertes importantes uniquement' }] as { key: NotificationChannel; label: string; hint: string }[])" :key="c.key" class="border-b border-sand-200 py-4 last:border-b-0">
        <FormsToggle :class="block.toggling.value === c.key ? 'pointer-events-none opacity-60' : ''" :model-value="!!block.prefs.value[c.key]" :label="c.label" :hint="c.hint" @update:model-value="block.toggle(c.key)" />
        <p v-if="block.failed.value?.channel === c.key" class="mb-0 mt-1.5 text-[14px] font-semibold text-danger-fg" role="alert">{{ block.failed.value.message }}</p>
      </div>
    </template>
  </AccountSection>
</template>
