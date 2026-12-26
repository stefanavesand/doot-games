import { tvScreens } from '../../utils/tv-screens'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Cross-Origin-Resource-Policy', 'same-origin')
  if (!useRuntimeConfig(event).public.tvMode || getHeader(event, 'x-doot-tv') !== '1')
    throw createError({ statusCode: 403 })
  const query = getQuery(event)
  const screen =
    query.remote === '1'
      ? tvScreens.control(getCookie(event, 'doot-remote') || '', (await requireUser(event)).id)
      : tvScreens.lookup(getCookie(event, 'doot-tv') || getHeader(event, 'x-doot-display') || '')
  const show = screen?.show
  if (!show || query.run !== show.id) throw createError({ statusCode: 410 })
  // Wait briefly for a changed frame instead of retransmitting static screens.
  for (let i = 0; i < 30 && show.sequence === Number(query.seq) && screen.show === show; i++) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  if (screen.show !== show || !show.frame || show.sequence === Number(query.seq)) {
    return sendNoContent(event)
  }
  setHeader(event, 'Content-Type', 'image/jpeg')
  setHeader(event, 'X-Frame', String(show.sequence))
  return show.frame
})
