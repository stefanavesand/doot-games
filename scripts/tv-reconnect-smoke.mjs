// Run only against the isolated TV preview with a disposable database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium, webkit, devices } from 'playwright'

const baseURL = 'http://127.0.0.1:3167'
const engine = process.env.WEBKIT ? webkit : chromium
const browser = await engine.launch()
const phone = await browser.newContext({ ...devices['iPhone 13'], baseURL })
const tv = await browser.newContext({ baseURL })
const headers = { origin: baseURL, 'x-doot-tv': '1' }
const page = await phone.newPage()
page.setDefaultTimeout(14000)
const click = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  const signup = await phone.request.post('/api/auth/sign-up/email', {
    headers,
    data: { name: 'Tester', email: `${randomUUID()}@example.com`, password: randomUUID() },
  })
  assert.equal(signup.status(), 200)
  const screen = await tv.newPage()
  const errors = []
  for (const tab of [screen, page]) tab.on('pageerror', (e) => errors.push(e.message))
  await screen.goto('/tv', { waitUntil: 'domcontentloaded' })
  const code = (await screen.locator('.screen strong').innerText()).replace(/\s/g, '')
  await page.goto(`/remote#${code}`, { waitUntil: 'domcontentloaded' })
  await click('Guess')
  await screen.getByText('Guessing Game', { exact: true }).first().waitFor()
  console.log('Paired and launched Guess')
  const status = async () =>
    (await phone.request.post('/api/screen', { headers, data: { action: 'status' } })).json()
  await click('Join as player')
  const player = page.frameLocator('iframe')
  await player.getByPlaceholder('e.g. Robin').fill('Robin')
  await player.getByRole('button', { name: /join game/i }).click()
  await click('Start game')
  await page.getByRole('button', { name: 'Open voting' }).waitFor()
  const first = await status()
  assert(first.native && first.run && !first.launch)
  await screen.reload({ waitUntil: 'domcontentloaded' })
  await screen.getByText(/Choose another game on your phone/).waitFor()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByText(/TV disconnected/).waitFor()
  assert.equal((await status()).primary, undefined)
  await click('Choose another game')
  await click('End game')
  await click('Faker')
  await screen.getByText('Faker', { exact: true }).first().waitFor()
  const second = await status()
  assert(second.run && second.run !== first.run)
  const stale = await phone.request.post('/api/screen', {
    headers,
    data: { action: 'stop', run: first.run },
  })
  assert.equal(stale.status(), 409)
  assert.equal((await status()).run, second.run)
  await click('Disconnect TV')
  await click('End game')
  await screen.locator('.screen strong').waitFor()
  assert.notEqual((await screen.locator('.screen strong').innerText()).replace(/\s/g, ''), code)
  assert.deepEqual(errors, [])
  console.log('Passed: reload both devices, switch to Faker, reject stale stop, revoke pairing')
} finally {
  await browser.close()
}
