<script setup lang="ts">
import type { TaxProfile, TaxpayerType } from '~/types/tax'

/** Particulier ou entreprise, et rappel avant chaque date. */
const props = defineProps<{ profile: TaxProfile }>()
const emit = defineEmits<{ close: []; saved: [message: string] }>()

const taxApi = useTaxApi()
const { busy, error, submit } = useSubmit()
const start = {
  type: (props.profile.taxpayer_type ?? '') as string,
  remind: props.profile.enabled && props.profile.reminders_enabled,
  days: String(props.profile.reminder_days_before)
}
const form = reactive({ ...start })
const dirty = computed(() => form.type !== start.type || form.remind !== start.remind || form.days !== start.days)
const DAYS = [3, 7, 14, 30]
const dayOptions = [...new Set([...DAYS, props.profile.reminder_days_before])].sort((a, b) => a - b).map(d => ({ value: String(d), label: d === 1 ? '1 jour avant' : `${d} jours avant` }))

async function save() {
  const ok = await submit(() => taxApi.updateProfile({
    ...(form.type ? { taxpayer_type: form.type as TaxpayerType } : {}),
    enabled: form.remind,
    reminders_enabled: form.remind,
    reminder_days_before: Number(form.days)
  }))
  if (ok) emit('saved', 'Réglages enregistrés.')
}
</script>

<template>
  <CoreFormModal title="Réglages" :busy="busy" :error="error" :disabled="!dirty" :dirty="dirty" @close="emit('close')" @save="save">
    <div class="flex flex-col gap-5">
      <div>
        <span class="mb-[7px] block text-[14px] font-bold">Vous louez en tant que</span>
        <FormsSegmentedControl v-model="form.type" :options="[{ value: 'individual', label: 'Particulier' }, { value: 'business', label: 'Entreprise' }]" />
      </div>
      <FormsToggle v-model="form.remind" label="Me rappeler les dates" hint="Une notification avant chaque date à venir." />
      <FormsSelect v-if="form.remind" v-model="form.days" label="Quand" :options="dayOptions" class="[&_select]:w-full" />
    </div>
  </CoreFormModal>
</template>
