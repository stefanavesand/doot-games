import { sniffImageType } from '../../utils/fetch-image'
import { localFilesEnabled, saveLocalFile, takeLocalUpload } from '../../utils/local-files'
import { readCappedBody } from '../../utils/read-capped-body'

export default defineEventHandler(async (event) => {
  if (!localFilesEnabled()) throw createError({ statusCode: 404 })
  const grant = takeLocalUpload(getHeader(event, 'x-doot-upload') || '')
  if (!grant) throw createError({ statusCode: 403 })
  const bytes = await readCappedBody(event, grant.size)
  if (bytes.length !== grant.size || sniffImageType(bytes) !== grant.type) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Image does not match the requested type or size.',
    })
  }
  await saveLocalFile(grant.key, bytes)
  return sendNoContent(event)
})
