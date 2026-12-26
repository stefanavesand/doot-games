import { readLocalFile } from '../../../utils/local-files'

export default defineEventHandler(async (event) => {
  const file = await readLocalFile(
    `uploads/${getRouterParam(event, 'owner')}/${getRouterParam(event, 'file')}`,
  )
  if (!file) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', file.contentType)
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  return file.body
})
