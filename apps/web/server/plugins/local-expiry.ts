import { expireLocalFiles, localFilesEnabled } from '../utils/local-files'

export default defineNitroPlugin((app) => {
  if (!localFilesEnabled()) return
  const sweep = () =>
    expireLocalFiles().catch((error) => console.warn('[doot] local expiry failed', error))
  void sweep()
  const timer = setInterval(sweep, 3600000)
  timer.unref()
  app.hooks.hook('close', () => clearInterval(timer))
})
