import { tvScreens } from '../../utils/tv-screens'

export default defineEventHandler(async (event) => {
  if (
    !useRuntimeConfig(event).public.tvMode ||
    getHeader(event, 'x-doot-tv') !== '1' ||
    (process.env.PUBLIC_BASE_URL &&
      getHeader(event, 'origin') !== new URL(process.env.PUBLIC_BASE_URL).origin)
  ) {
    throw createError({ statusCode: 403 })
  }
  const user = await requireUser(event)
  const screen = tvScreens.control(getCookie(event, 'doot-remote') || '', user.id)
  const { run, name } = getQuery(event)
  if (!screen?.show?.upload || screen.show.id !== run) throw createError({ statusCode: 409 })
  const limit = 16 * 1024 * 1024
  const length = Number(getHeader(event, 'content-length'))
  if (!(length > 0 && length <= limit)) throw createError({ statusCode: 413 })
  if (typeof name !== 'string' || name.length > 200 || /[\\/\0]/.test(name))
    throw createError({ statusCode: 400 })
  const buffer = await readRawBody(event, false)
  if (!buffer || buffer.length !== length || screen.show?.id !== run)
    throw createError({ statusCode: 400 })
  await screen.show.upload(name, buffer)
  return { loaded: true }
})
