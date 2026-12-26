import { createTvPairing } from '../../utils/tv-pairing'

const screens = createTvPairing()

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  if (!import.meta.dev && !config.public.castAppId) throw createError({ statusCode: 404 })
  setHeader(event, 'Cache-Control', 'no-store')
  if (getHeader(event, 'x-doot-tv') !== '1') throw createError({ statusCode: 400 })
  const body = await readBody(event)
  if (body?.action === 'open') {
    const screen = screens.open()
    if (!screen) throw createError({ statusCode: 429 })
    return screen
  }
  if (!/^[A-F0-9]{10}$/.test(body?.code ?? '')) throw createError({ statusCode: 400 })
  if (body.action === 'pair') {
    const user = await requireUser(event)
    if (typeof body.gameId !== 'string') throw createError({ statusCode: 400 })
    const game = await getGame(body.gameId, user.id)
    if (!game || game.ownerId !== user.id) throw createError({ statusCode: 404 })
    if (
      !screens.pair(body.code, {
        ownerId: user.id,
        gameId: game.id,
        firstPlayerDrives: body.drive === true,
      })
    ) {
      throw createError({ statusCode: 409 })
    }
    return { paired: true }
  }
  if (body.action !== 'take') throw createError({ statusCode: 400 })
  const launch = screens.take(body.code, body.secret)
  if (launch === undefined) throw createError({ statusCode: 410 })
  if (!launch) return { waiting: true }
  const game = await getGame(launch.gameId, launch.ownerId)
  if (!game || game.ownerId !== launch.ownerId) throw createError({ statusCode: 404 })
  return {
    pluginId: game.pluginId,
    themeId: game.themeId,
    config: await resolveDeckRefs(game.config, launch.ownerId),
    drive: launch.firstPlayerDrives,
  }
})
