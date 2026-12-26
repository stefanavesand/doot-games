// Join an existing TV test room with two temporary, isolated phone clients.
// Run with BASE_URL and ROOM set. Start the game from the paired remote.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const { BASE_URL, ROOM } = process.env
assert(BASE_URL && ROOM && /^[A-Z0-9]{4}$/.test(ROOM))
const browser = await chromium.launch()
try {
  const players = await Promise.all(['Robin', 'Alex'].map(async name => {
    const player = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    await player.goto(new URL(`/play/${ROOM}`, BASE_URL).href)
    await player.getByPlaceholder('e.g. Robin').fill(name)
    await player.getByRole('button', { name: /join game/i }).click()
    await player.getByText(/You are in/i).first().waitFor()
    console.log(name, 'joined')
    return player
  }))
  await Promise.all(players.map(async player => {
    await player.getByText(/Get ready|Lock it in|Locked in/i).first().waitFor({ timeout: 120000 })
    console.log('Round started')
    await player.waitForTimeout(60000)
    assert.equal(await player.getByText(/Waiting for the host to start/i).count(), 0)
    assert.equal(new URL(player.url()).pathname, `/play/${ROOM}`)
    console.log('Player stayed in room')
  }))
} finally {
  await browser.close()
}
