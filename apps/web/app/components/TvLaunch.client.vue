<script setup lang="ts">
import { screenRequest } from '../utils/screen'
import { prepareCast } from '../utils/tv-cast'

const props = defineProps<{ gameId: string }>()
const appId = useRuntimeConfig().public.castAppId
const native = useRuntimeConfig().public.tvNative
const tvMode = useRuntimeConfig().public.tvMode
const enabled = tvMode || import.meta.dev || !!appId
const tv = useRoute().query.tv
const scanned = typeof tv === 'string' && /^[A-F0-9]{10}$/.test(tv)
const code = ref(scanned ? tv : '')
const drive = ref(false)
const busy = ref(false)
const status = ref('')
const cast = shallowRef<() => Promise<string>>()
onMounted(async () => {
  if (!appId) return
  try {
    cast.value = await prepareCast(appId)
  } catch {
    if (!tvMode) status.value = 'Cast unavailable here. Use the TV code instead.'
  }
})

async function launch(useCast: boolean) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try {
    const key = useCast ? await cast.value?.() : code.value.toUpperCase().replace(/\s/g, '')
    if (!key) throw new Error('No code')
    if (useCast && native && tvMode) {
      await screenRequest('claim', { code: key })
      try {
        await screenRequest('launch', { gameId: props.gameId })
      } catch {
        status.value = 'Connected. Open TV remote to choose a game.'
        return
      }
      return await navigateTo('/remote')
    }
    await $fetch('/api/tv', {
      method: 'POST',
      headers: { 'x-doot-tv': '1' },
      body: { action: 'pair', code: key, drive: drive.value, gameId: props.gameId },
    })
    code.value = ''
    status.value = 'Sent to TV. Join using the player code on screen.'
  } catch {
    status.value = 'Could not pair. Check the TV code or reconnect your screen.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <template v-if="tvMode && native">
    <NuxtLink to="/remote" class="btn btn-ghost">TV remote</NuxtLink>
    <button v-if="cast" class="btn btn-primary" type="button" :disabled="busy" @click="launch(true)">
      {{ busy ? 'Connecting…' : 'Cast to TV' }}
    </button>
    <span v-if="status" role="status">{{ status }}</span>
  </template>
  <details v-else-if="enabled" class="launch" :open="scanned">
    <summary class="btn btn-ghost">Play on TV</summary>
    <form @submit.prevent="launch(false)">
      <NuxtLink v-if="tvMode" to="/remote" class="btn btn-primary">TV remote</NuxtLink>
      <label v-if="!tvMode || (cast && !native)"><input v-model="drive" type="checkbox" /> Let the first player control supported rounds</label>
      <button v-if="cast && !scanned" class="btn btn-primary" type="button" :disabled="busy" @click="launch(true)">Cast to TV</button>
      <label v-if="!tvMode"><template v-if="scanned">TV pairing code</template>
        <template v-else>Open <a href="/tv" target="_blank" rel="noopener">/tv</a> on your screen and enter its pairing code</template>
        <input v-model="code" required placeholder="ABCDE 12345" autocomplete="off" maxlength="11" />
      </label>
      <button v-if="!tvMode" class="btn btn-primary" :disabled="busy">Send to TV</button>
      <span role="status">{{ status }}</span>
    </form>
  </details>
</template>

<style scoped>
.launch form { display: grid; gap: 12px; max-width: 22rem; padding: 16px; }
.launch input:not([type=checkbox]) { display: block; padding: 10px; font-size: 1.1rem; width: 100%; margin-top: 8px; }
</style>
