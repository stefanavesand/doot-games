// Run a locally built TV server from the checkout with the workspace Playwright
// install and the native libSQL binding that Nitro can omit on Apple Silicon.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { delimiter, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../apps/web/', import.meta.url))
const web = createRequire(resolve(cwd, 'package.json'))
const libsql = createRequire(web.resolve('@libsql/client')).resolve('libsql')
const nodePath = [dirname(dirname(libsql)), process.env.NODE_PATH].filter(Boolean).join(delimiter)
const server = spawn(process.execPath, ['--env-file=.env', '.output/server/index.mjs'], {
  cwd,
  env: { HOST: '127.0.0.1', PORT: '3100', ...process.env, NODE_PATH: nodePath },
  stdio: 'inherit',
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
server.on('exit', (code) => {
  process.exitCode = code ?? 1
})
