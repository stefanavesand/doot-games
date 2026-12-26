import { describe, expect, it, vi } from 'vitest'
import { createTvPairing } from './tv-pairing'

const launch = { gameId: 'game', ownerId: 'owner', firstPlayerDrives: false }
describe('TV launch', () => {
  it('only lets the original screen take the first launch, exactly once', () => {
    const store = createTvPairing()
    const screen = store.open()
    if (!screen) throw new Error('Missing screen')
    const { code, secret } = screen
    expect(store.take(code, secret)).toBeNull()
    expect(store.pair(code, launch)).toBe(true)
    expect(store.pair(code, { ...launch, gameId: 'other' })).toBe(false)
    expect(store.take(code, 'wrong')).toBeUndefined()
    expect(store.take(code, secret)).toEqual(launch)
    expect(store.take(code, secret)).toBeUndefined()
  })
  it('expires claimed and unused screens and bounds storage', () => {
    vi.useFakeTimers()
    try {
      const store = createTvPairing(2)
      const a = store.open()
      const b = store.open()
      if (!a || !b) throw new Error('Missing screens')
      store.pair(a.code, launch)
      expect(store.open()).toBeUndefined()
      vi.advanceTimersByTime(120000)
      expect(store.take(a.code, a.secret)).toBeUndefined()
      expect(store.pair(b.code, launch)).toBe(false)
      expect(store.open()).toBeDefined()
    } finally {
      vi.useRealTimers()
    }
  })
})
