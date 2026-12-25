<script setup lang="ts">
import type { Mandate } from '~/types/team'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { errorText } from '~/utils/apiErrors'
import { agentChanges, agentName, propertiesOfAgent } from '~/utils/team'

/** Biens confiés à un agent mandaté. Un bien n'a qu'un agent : le cocher ici le retire à l'agent précédent. */
const props = defineProps<{
  mandate: Mandate
  properties: { id: string; name: string; agent_id: string | null }[]
  /** Nom des agents mandatés, par identifiant de compte. */
  agents: Record<string, string>
}>()
const emit = defineEmits<{ close: []; saved: []; changed: [] }>()

const mandatesApi = useMandatesApi()
const picked = ref(propertiesOfAgent(props.properties, props.mandate.agent_id).map(p => p.id))
const changes = computed(() => agentChanges(props.properties, props.mandate.agent_id, picked.value))
const notes = computed(() => Object.fromEntries(props.properties
  .filter(p => p.agent_id && p.agent_id !== props.mandate.agent_id)
  .map((p) => {
    const other = props.agents[p.agent_id!] ?? 'un autre agent'
    return [p.id, picked.value.includes(p.id) ? `Sera retiré à ${other}` : `Déjà confié à ${other}`]
  })))

const busy = ref(false)
const error = ref('')
/** Une requête par bien : en cas d'échec, `changed` relit les biens, et réessayer n'envoie que le reste. */
async function save() {
  busy.value = true
  error.value = ''
  let done = 0
  for (const c of [...changes.value]) {
    try {
      await mandatesApi.assignAgent(c.id, c.agentId)
      done++
    } catch (e) {
      const fallback = "le changement n'a pas pu être enregistré."
      error.value = `${c.name} : ${e instanceof ApiRequestError ? errorText(e.mapped, fallback) : fallback}`
      break
    }
  }
  busy.value = false
  if (!error.value) emit('saved')
  else if (done) emit('changed')
}
</script>

<template>
  <CoreFormModal :title="`Biens confiés à ${agentName(mandate)}`" width="520px" :busy="busy" :error="error" :disabled="!changes.length" :dirty="!!changes.length" @close="emit('close')" @save="save">
    <ProPropertyChecks v-model="picked" :properties="properties" who="un agent" :notes="notes" />
  </CoreFormModal>
</template>
