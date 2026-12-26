<script setup lang="ts">
const props = defineProps<{ run: string; remote?: boolean; displayKey?: string }>()
const emit = defineEmits<{ tap: [x: number, y: number] }>()
const src = ref('')
let disposed = false
let sequence = '0'
let timer: ReturnType<typeof setTimeout>
const controller = new AbortController()

async function next() {
  let delay = props.remote ? 180 : 50
  try {
    const query = new URLSearchParams({ run: props.run, seq: sequence, remote: props.remote ? '1' : '0' })
    const response = await fetch(`/api/screen/frame?${query}`, {
      headers: { 'x-doot-tv': '1', ...(props.displayKey ? { 'x-doot-display': props.displayKey } : {}) }, signal: controller.signal, cache: 'no-store',
    })
    if (!response.ok) throw new Error('Frame unavailable')
    if (response.status === 200) {
      const blob = await response.blob()
      if (disposed) return
      sequence = response.headers.get('X-Frame') || '0'
      const old = src.value
      src.value = URL.createObjectURL(blob)
      if (old) URL.revokeObjectURL(old)
    }
  } catch {
    delay = 1000
  } finally {
    if (!disposed) timer = setTimeout(next, delay)
  }
}
function tap(event: MouseEvent) {
  if (!props.remote) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  emit('tap', (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
}
onMounted(next)
onScopeDispose(() => {
  disposed = true
  controller.abort()
  clearTimeout(timer)
  if (src.value) URL.revokeObjectURL(src.value)
})
</script>
<template>
  <div :class="remote ? 'preview' : 'display'">
    <img v-if="src" :src="src" alt="Live game screen" draggable="false" @click="tap">
    <p v-else>Starting game…</p>
  </div>
</template>
<style scoped>
.display { position: fixed; inset: 0; background: #171310; color: white; display: grid; place-items: center; }
.display img { width: 100vw; height: 100vh; object-fit: contain; }
.preview { background: #171310; color: white; aspect-ratio: 16/9; display: grid; place-items: center; }
.preview img { width: 100%; display: block; cursor: pointer; }
</style>
