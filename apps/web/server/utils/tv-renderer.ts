import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import type { Browser } from 'playwright'
import { tvSecret, type TvShow } from './tv-screens'

// A private browser per game keeps timers, local component state, secrets and
// custom game loops alive independently of both the TV and the controller.
export function renderTvGame(launch: { pluginId: string; drive: boolean }): TvShow {
  let browser: Browser | undefined
  let closed = false
  const show: TvShow = {
    id: tvSecret(),
    sequence: 0,
    close() {
      closed = true
      show.frame = undefined
      void browser?.close()
    },
  }
  async function start() {
    const origin = new URL(process.env.PUBLIC_BASE_URL || 'http://localhost:3000').origin
    const require = createRequire(resolve(process.cwd(), 'package.json'))
    const { chromium } = require('playwright') as typeof import('playwright')
    if (closed) return
    browser = await chromium.launch({ chromiumSandbox: true })
    if (closed) return browser.close()
    browser.on('disconnected', () => {
      if (!closed) show.failed = true
    })
    const page = await browser.newPage({
      viewport: { width: 1440, height: 810 },
      acceptDownloads: false,
      serviceWorkers: 'block',
    })
    page.on('popup', (popup) => void popup.close())
    page.on('dialog', (dialog) => void dialog.dismiss())
    page.on('crash', () => {
      show.failed = true
    })
    // Keep navigation and account APIs outside the remote control surface.
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (req.isNavigationRequest() && (url.origin !== origin || url.pathname !== '/host/screen'))
        return route.abort()
      if (url.origin !== origin) {
        if (launch.pluginId === 'retro-arcade' && url.origin === 'https://cdn.emulatorjs.org')
          return route.continue()
        if (
          [
            'fonts.gstatic.com',
            'fonts.googleapis.com',
            'doot.sfo3.cdn.digitaloceanspaces.com',
            'drive.google.com',
            'drive.usercontent.google.com',
            'lh3.googleusercontent.com',
          ].includes(url.hostname) &&
          url.protocol === 'https:'
        )
          return route.continue()
        return route.abort()
      }
      if (url.pathname === '/api/renderer-launch') return route.fulfill({ json: launch })
      if (url.pathname.startsWith('/api/auth/') && req.method() !== 'GET') return route.abort()
      if (url.pathname.startsWith('/api/screen')) return route.abort()
      return route.continue()
    })
    await page.goto(`${origin}/host/screen`, { waitUntil: 'domcontentloaded' })
    const code = page.locator('.bar-right .code').first()
    await code.waitFor({ timeout: 30000 })
    show.room = (await code.innerText()).trim()
    const cdp = await page.context().newCDPSession(page)
    cdp.on('Page.screencastFrame', (frame) => {
      if (closed) return
      show.frame = Buffer.from(frame.data, 'base64')
      show.sequence++
      void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
    })
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 })
    const primary = page.locator(
      '.lobby-actions button:visible:enabled, .stage-controlbar button:visible:enabled',
    )
    const update = async () => {
      const labels = await primary.allInnerTexts()
      show.primary = labels.length === 1 ? labels[0]?.trim() : undefined
      show.room = (await code.innerText({ timeout: 3000 })).trim()
    }
    const timer = setInterval(() => {
      void update().catch(() => {})
    }, 1000)
    browser.on('disconnected', () => clearInterval(timer))
    if (launch.pluginId === 'retro-arcade') {
      show.upload = async (name, buffer) => {
        await page
          .locator('input[type=file]')
          .first()
          .setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
      }
    }
    show.input = async (cmd) => {
      const { x, y, text, scroll } = cmd
      if (typeof cmd.primary === 'string') {
        if (!cmd.primary || cmd.primary !== show.primary) return
        show.primary = undefined
        await primary
          .and(page.getByRole('button', { name: cmd.primary, exact: true }))
          .click({ timeout: 1500 })
      } else if (
        typeof x === 'number' &&
        typeof y === 'number' &&
        x >= 0 &&
        x < 1 &&
        y >= 0 &&
        y < 1
      ) {
        await page.mouse.click(x * 1440, y * 810)
      } else if (typeof text === 'string' && text.length <= 500) {
        await page.keyboard.insertText(text)
      } else if (scroll === 1 || scroll === -1) {
        await page.mouse.wheel(0, scroll * 450)
      } else return
      await update()
    }
  }
  void start().catch((error) => {
    if (!closed) {
      console.error('[tv] Renderer failed', error.message.slice(0, 180))
      show.failed = true
      show.close()
    }
  })
  return show
}
