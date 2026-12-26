import { randomBytes } from 'node:crypto'

type Launch = { gameId: string; ownerId: string; firstPlayerDrives: boolean }
type Screen = { expires: number; secret: string; launch?: Launch }

// Single-process prototype. Only the receiver knows the redemption secret.
// No account cookies, game content or player data are stored here.
export function createTvPairing(limit = 256) {
  const screens = new Map<string, Screen>()
  function lookup(code: string) {
    const screen = screens.get(code)
    if (screen && screen.expires > Date.now()) return screen
    screens.delete(code)
  }
  return {
    open() {
      for (const code of screens.keys()) lookup(code)
      if (screens.size >= limit) return
      const code = randomBytes(5).toString('hex').toUpperCase()
      if (screens.has(code)) return
      const screen = { secret: randomBytes(32).toString('hex'), expires: Date.now() + 120_000 }
      screens.set(code, screen)
      return { code, ...screen }
    },
    pair(code: string, launch: Launch) {
      const screen = lookup(code)
      if (!screen || screen.launch) return false
      screen.launch = launch
      return true
    },
    take(code: string, secret: string) {
      const screen = lookup(code)
      if (!screen || screen.secret !== secret) return undefined
      if (!screen.launch) return null
      screens.delete(code)
      return screen.launch
    },
  }
}
