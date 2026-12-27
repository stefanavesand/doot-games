// Run against a Cast-enabled local server. Simulate CAF and the game handoff.
// The real pairing challenge is requested, but no phone or Cast hardware is involved.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  tv.on('pageerror', (error) => errors.push(error.message))
  await tv.addInitScript(() => {
    window.cast = {
      framework: {
        system: { MessageType: { JSON: 1 } },
        CastReceiverContext: {
          getInstance: () => ({ addCustomMessageListener() {}, start() {}, stop() {} }),
        },
      },
    }
  })
  let pluginId
  await tv.route('**/api/tv', (route) => {
    if (route.request().postDataJSON().action !== 'take') return route.continue()
    return route.fulfill({ json: { pluginId, drive: false } })
  })
  await tv.route('**/api/screen', (route) => {
    const body = route.request().postDataJSON()
    if (body.action !== 'display' || !body.retry) return route.continue()
    return route.fulfill({
      json: { native: true, paired: true, run: pluginId, launch: body.run ? undefined : { pluginId } },
    })
  })
  const url = new URL('/tv?cast=1', process.env.BASE_URL || 'http://127.0.0.1:3100')
  tv.setDefaultTimeout(15000)
  for (const [id, title] of [
    ['guess', 'Guessing Game'],
    ['faker', 'Faker'],
    ['pit-party', 'PIT PARTY'],
    ['guess', 'Guessing Game'],
  ]) {
    pluginId = id
    if (tv.url() === url.href) await tv.reload()
    else await tv.goto(url.href)
    await tv.getByText(title, { exact: true }).first().waitFor()
    console.log(id, 'lobby visible')
    if (id === 'pit-party') {
      for (const label of ['KEYBOARD', 'PICK & RACE', 'START RACE']) {
        await tv.locator('button').filter({ hasText: label }).first().click()
      }
      await tv.locator('.hud .pane').first().waitFor()
      console.log('Race HUD visible')
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
