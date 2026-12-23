<script setup lang="ts">
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'

/** Mandater un agent, par son e-mail ou son téléphone. */
const emit = defineEmits<{ close: []; invited: [contact: string] }>()

const mandatesApi = useMandatesApi()
const contact = ref('')
const busy = ref(false)
const error = ref('')

async function save() {
  const v = contact.value.trim()
  busy.value = true
  error.value = ''
  try {
    await mandatesApi.create(v.includes('@') ? { agent_email: v } : { agent_phone_number: v.replace(/\s/g, '') })
    emit('invited', v)
  } catch (e) {
    const fallback = "L'invitation n'a pas pu être envoyée."
    const message = e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback
    error.value = /rôle agent/.test(message)
      ? "Ce compte n'est pas un compte d'agent : il ne peut pas recevoir de mandat. Vous pouvez l'inviter dans votre équipe."
      : message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <CoreFormModal title="Mandater un agent" save="Envoyer l'invitation" saving="Envoi…" :busy="busy" :error="error" :disabled="!contact.trim()" :dirty="!!contact.trim()" @close="emit('close')" @save="save">
    <p class="mb-4 mt-0 text-[15px] leading-[1.6] text-[var(--text-secondary)]">L'agent doit avoir un compte d'agent sur Ekaaro. Une fois l'invitation acceptée, vous choisissez les biens à lui confier.</p>
    <FormsInput v-model="contact" label="E-mail ou téléphone de l'agent" placeholder="agent@exemple.bj ou 0197000000" :invalid="!!error" />
  </CoreFormModal>
</template>
