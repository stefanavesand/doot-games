<script setup lang="ts">
import type { GameComposition } from '@doot-games/sdk'
import { DootLogo, QrCode } from '@doot-games/ui'
import { receiveCast } from '../utils/tv-cast'

if (!import.meta.dev && !useRuntimeConfig().public.castAppId && !useRuntimeConfig().public.tvMode) {
  throw createError({ statusCode: 404, statusMessage: 'TV Mode is disabled' })
}
// The Android TV Cast runtime can still run Chromium 92. Nuxt's router
// needs Object.hasOwn before hydration, so include this in the SSR head.
useHead({
  script: [{
    key: 'tv-has-own',
    innerHTML: `if (!Object.hasOwn) Object.defineProperty(Object, 'hasOwn', {
      value: function hasOwn(object, key) { return Object.prototype.hasOwnProperty.call(object, key) },
      configurable: true, writable: true
    })`,
  }],
})
const castMode = useRoute().query.cast === '1' && !!useRuntimeConfig().public.castAppId
const persistent = useRuntimeConfig().public.tvMode && (!castMode || useRuntimeConfig().public.tvNative)
const code = ref('')
const baseUrl = useRuntimeConfig().public.baseUrl || useRequestURL().origin
const error = ref('')
const game = shallowRef<{
  pluginId: string
  themeId: string
  config: GameComposition
  drive: boolean
}>()
let disposed = false
let stopCast: (() => void) | undefined
let timer: ReturnType<typeof setTimeout>
const post = <T>(body: object) =>
  $fetch<T>('/api/tv', { method: 'POST', headers: { 'x-doot-tv': '1' }, body })

async function open() {
  error.value = ''
  code.value = ''
  try {
    const screen = await post<{ code: string; secret: string }>({ action: 'open' })
    if (disposed) return
    code.value = screen.code
    if (castMode && !stopCast) stopCast = await receiveCast(() => code.value)
    async function poll() {
      if (disposed) return
      try {
        const response = await post<NonNullable<typeof game.value> | { waiting: true }>({
          action: 'take',
          code: screen.code,
          secret: screen.secret,
        })
        if (disposed) return
        if ('waiting' in response) timer = setTimeout(poll, 1500)
        else {
          code.value = ''
          resetHostSession('tv')
          game.value = response
        }
      } catch (e) {
        if (disposed) return
        if ((e as { statusCode?: number }).statusCode === 410) return open()
        error.value = 'Connection lost. Reconnect to get a new code.'
      }
    }
    await poll()
  } catch (cause) {
    console.error('TV setup failed', cause)
    error.value = 'TV unavailable. Check your connection and receiver settings.'
  }
}
onMounted(() => { if (!persistent) void open() })
onScopeDispose(() => {
  disposed = true
  clearTimeout(timer)
  stopCast?.()
})
</script>

<template>
  <TvScreen v-if="persistent" :cast-mode="castMode" />
  <HostRoom v-else-if="game" :plugin-id="game.pluginId" :config="game.config" :theme-id="game.themeId" :tv-drive="game.drive" />
  <main v-else class="tv">
    <DootLogo :size="72" />
    <template v-if="error">
      <p role="alert">{{ error }}</p>
      <button class="btn btn-primary" @click="open">Reconnect</button>
    </template>
    <template v-else>
      <h1>Play on this TV</h1>
      <p>Scan to choose a game on your phone</p>
      <QrCode v-if="code" :value="`${baseUrl}/mine?tv=${code}`" :size="512" alt="Scan to choose a game for this TV" />
      <strong aria-live="polite">{{ code ? code.slice(0, 5) + ' ' + code.slice(5) : 'Connecting…' }}</strong>
      <p>Pairing code · Refreshes every two minutes</p>
    </template>
  </main>
</template>

<style scoped>
.tv { display: grid; justify-items: center; align-content: center; min-height: 100vh; min-height: 100dvh; gap: 2vh; text-align: center; font-size: 3.6vh; }
.tv :deep(.qr) { width: 35vh; height: 35vh; padding: 2.5vh; }
.tv strong { font: bold 10vh monospace; letter-spacing: .05em; }
.tv p, .tv h1 { margin: 0; }
</style>
