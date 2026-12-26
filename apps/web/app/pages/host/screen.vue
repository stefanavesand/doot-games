<script setup lang="ts">
import type { GameComposition } from '@doot-games/sdk'

// Only the isolated renderer can resolve this request. No owner session or
// reusable content URL is passed into the display or the renderer.
const game = shallowRef<{ pluginId: string; config?: GameComposition; themeId?: string; drive: boolean }>()
onMounted(async () => {
  game.value = await $fetch('/api/renderer-launch')
})
</script>
<template>
  <HostRoom v-if="game" :plugin-id="game.pluginId" :config="game.config" :theme-id="game.themeId" :tv-drive="game.drive" />
</template>
