<script setup lang="ts">
import type { HostControl } from '@doot-games/games'
import type { ScreenState } from '../utils/screen'

defineProps<{
  game: NonNullable<ScreenState['launch']>
  run: string
  onControl: (control: HostControl) => void
}>()

const connection = useHostConnection('tv')
</script>

<template>
  <HostRoom :key="run" :connection="connection" :switching="!!game.previousRun"
    :plugin-id="game.pluginId" :config="game.config" :theme-id="game.themeId"
    :tv-drive="false" :on-control="onControl" />
</template>
