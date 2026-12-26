import assert from 'node:assert/strict'
import { request as httpRequest } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'

const origin = 'http://localhost:3000'
const request = (path, opts = {}) => fetch(new URL(path, origin), opts)
const post = (path, data, cookie = '') =>
  request(path, {
    method: 'POST',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
const html = await (await request('/')).text()
const data = '.data/test-state'
if (process.argv[2] === 'after') {
  assert(html.includes('tvMode:false') && html.includes('castAppId:"ABC12345"'))
  const { cookie, url } = JSON.parse(readFileSync(data, 'utf8'))
  const session = await request('/api/auth/get-session', { headers: { cookie } })
  assert((await session.json())?.user?.id)
  assert.equal((await request(url)).status, 200)
  console.log('Recreated with persistent login and image, changed TV and Cast settings')
} else {
  assert(html.includes('tvMode:true') && html.includes('castAppId:""'))
  assert(html.includes('ws://localhost:3000/relay'))
  assert.equal((await request('/relay')).status, 403)
  await new Promise((resolve, reject) => {
    const req = httpRequest(new URL('/relay', origin), {
      headers: {
        origin,
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    })
    req.setTimeout(5000, () => req.destroy(new Error('Relay timed out')))
    req.on('error', reject)
    req.on('response', res => reject(new Error(`Relay responded ${res.statusCode}`)))
    req.on('upgrade', (_res, socket) => {
      socket.destroy()
      resolve()
    })
    req.end()
  })
  const signup = await post('/api/auth/sign-up/email', {
    name: 'Tester',
    email: 'tester@example.com',
    password: crypto.randomUUID(),
  })
  assert.equal(signup.status, 200)
  const cookie = signup.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const info = await post(
    '/api/uploads/presign',
    { contentType: 'image/png', size: png.length },
    cookie,
  )
  assert.equal(info.status, 200)
  const { uploadUrl, publicUrl, headers } = await info.json()
  const put = () => request(uploadUrl, { method: 'PUT', headers, body: png })
  assert.equal((await put()).status, 204)
  assert.equal((await put()).status, 403)
  const file = await request(publicUrl)
  assert.equal(file.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png)
  const blob = await post('/api/rooms/ABCD/blobs', { score: 3 })
  assert.equal(blob.status, 200)
  assert.deepEqual(await (await request((await blob.json()).url)).json(), { score: 3 })
  writeFileSync(data, JSON.stringify({ cookie, url: publicUrl }), { mode: 0o600 })
  console.log('Offline startup, account, single-use image upload and room blob passed')
}
