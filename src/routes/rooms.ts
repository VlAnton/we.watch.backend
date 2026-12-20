import { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { recommendationItemSchema, tmdbPaginatedSchema } from '#schemas/media.schema.js'
import { NormalizedMediaItem } from '#schemas/media.schema.js'
import {
  deleteMediaRatingInRoom,
  getAllRoomRatings,
  getMediaRatingsInRoom,
  rateMediaInRoom
} from '#services/rating.service.js'
import {
  addMovieToWatchlist,
  createRoom,
  deleteRoom,
  getJoinedRooms,
  getRoomDetails,
  getRoomWatchlist,
  getUserRooms,
  getUserRoomsWithMovies,
  isUserInRoom,
  joinRoomByCode,
  leaveRoom,
  removeMovieFromWatchlist,
  updateWatchlistItemStatus
} from '#services/room.service.js'
import { getFilmRecommendations, getTvRecommendations } from '#services/tmdb.service.js'

const createRoomSchema = z.object({
  name: z.string().min(1, 'Укажите название комнаты')
})

const joinRoomSchema = z.object({
  code: z.string().min(1, 'Укажите код комнаты')
})

const addMovieSchema = z.object({
  movieId: z.number().int().positive(),
  title: z.string().min(1),
  posterPath: z.string().nullable().optional(),
  mediaType: z.enum(['movie', 'tv']).default('movie')
})

const rateBodySchema = z.object({
  movieId: z.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']).default('movie'),
  rating: z.number().int().min(1).max(10)
})

const updateStatusBodySchema = z.object({
  status: z.enum(['to_watch', 'watched']),
  mediaType: z.enum(['movie', 'tv']).optional().default('movie')
})

export async function roomsRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.post('/', async (request, reply) => {
    const parse = createRoomSchema.safeParse(request.body)
    if (!parse.success) return reply.code(400).send({ error: parse.error.issues })

    const room = createRoom(request.user.id, parse.data.name.trim())
    return reply.code(201).send({ success: true, room })
  })

  fastify.delete<{ Params: { roomId: string } }>('/:roomId', async (request, reply) => {
    const roomId = parseInt(request.params.roomId, 10)

    if (isNaN(roomId)) {
      return reply.code(400).send({ error: 'Некорректный идентификатор комнаты' })
    }

    const result = await deleteRoom(roomId, request.user.id)

    if (result.status === 'not_found') {
      return reply.code(404).send({ error: 'Комната не найдена' })
    }

    if (result.status === 'forbidden') {
      return reply.code(403).send({ error: 'Удалить комнату может только её создатель' })
    }

    // fastify.io.to(`room_${roomId}`).emit('room_deleted', {
    //   roomId,
    //   name: result.room?.name
    // })

    return reply.code(200).send({
      success: true,
      message: 'Комната успешно удалена',
      room: result.room
    })
  })

  fastify.post('/join', async (request, reply) => {
    const parse = joinRoomSchema.safeParse(request.body)
    if (!parse.success) return reply.code(400).send({ error: parse.error.issues })

    try {
      const room = joinRoomByCode(request.user.id, parse.data.code.trim())
      return reply.send({ success: true, room })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      return reply.code(400).send({ error: err.message })
    }
  })

  fastify.post<{ Params: { roomId: string } }>(
    '/:roomId/leave',
    async (request, reply) => {
      const roomId = parseInt(request.params.roomId, 10)

      if (isNaN(roomId)) {
        return reply.code(400).send({ error: 'Некорректный идентификатор комнаты' })
      }

      const result = await leaveRoom(roomId, request.user.id)

      if (result.status === 'not_found') {
        return reply.code(404).send({ error: 'Комната не найдена' })
      }

      if (result.status === 'owner_cannot_leave') {
        return reply.code(403).send({
          error: 'Создатель не может выйти из комнаты — вы можете только удалить её'
        })
      }

      if (result.status === 'not_member') {
        return reply.code(400).send({ error: 'Вы не состоите в этой комнате' })
      }

      // fastify.io?.to(`room_${roomId}`).emit('member_left', {
      //   roomId,
      //   userId: request.user.id
      // })

      return reply.code(200).send({
        success: true,
        message: 'Вы вышли из комнаты'
      })
    }
  )

  fastify.get<{
    Querystring: {
      query?: string
    }
  }>('/my', async (request) => {
    const userRooms = getUserRooms(request.user.id, request.query.query)
    return { rooms: userRooms }
  })

  fastify.get<{ Querystring: { query?: string } }>('/joined', async (request) => {
    const query = request.query.query || ''
    const rooms = getJoinedRooms(request.user.id, query)
    return { rooms }
  })

  fastify.get<{
    Params: { roomId: string }
    Querystring: {
      query?: string
    }
  }>('/:roomId/watchlist', async (request, reply) => {
    const roomId = Number(request.params.roomId)
    const { query } = request.query
    if (!isUserInRoom(request.user.id, roomId)) {
      return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
    }

    const watchlist = getRoomWatchlist(roomId, query)
    const room = getRoomDetails(roomId)
    return { room, watchlist }
  })

  fastify.get('/my/with-movies', async (request) => {
    return getUserRoomsWithMovies(request.user.id)
  })

  fastify.post<{ Params: { roomId: string } }>(
    '/:roomId/watchlist',
    async (request, reply) => {
      const roomId = Number(request.params.roomId)
      if (!isUserInRoom(request.user.id, roomId)) {
        return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
      }

      const parse = addMovieSchema.safeParse(request.body)
      if (!parse.success) return reply.code(400).send({ error: parse.error.issues })

      try {
        const item = addMovieToWatchlist({
          roomId,
          movieId: parse.data.movieId,
          title: parse.data.title,
          posterPath: parse.data.posterPath,
          addedBy: request.user.id,
          mediaType: parse.data.mediaType
        })

        // fastify.io.to(`room_${roomId}`).emit('movie_added', {
        //   ...item,
        //   addedByUserId: request.user.id
        // })

        return reply.code(201).send({ success: true, item })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } catch (err: any) {
        if (err.message?.includes('UNIQUE constraint failed')) {
          return reply.code(409).send({ error: 'Этот фильм уже есть в списке' })
        }
        throw err
      }
    }
  )

  fastify.delete<{
    Params: {
      roomId: string
      movieId: string
    }
  }>('/:roomId/watchlist/:movieId', async (request, reply) => {
    const roomId = parseInt(request.params.roomId, 10)
    const movieId = parseInt(request.params.movieId, 10)

    if (isNaN(roomId) || isNaN(movieId)) {
      return reply.code(400).send({ error: 'Некорректный roomId или movieId' })
    }

    if (!isUserInRoom(request.user.id, roomId)) {
      return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
    }

    const removedMovie = removeMovieFromWatchlist(roomId, movieId)

    if (!removedMovie) {
      return reply.code(404).send({ error: 'Фильм не найден в списке комнаты' })
    }

    // Отправляем Real-Time событие всем участникам комнаты
    // fastify.io.to(`room_${roomId}`).emit('movie_removed', {
    //   roomId,
    //   movieId,
    //   removedByUserId: request.user.id
    // })

    return reply.code(200).send({
      success: true,
      item: removedMovie
    })
  })

  fastify.post<{ Params: { roomId: string } }>(
    '/:roomId/ratings',
    async (request, reply) => {
      const roomId = Number(request.params.roomId)
      if (Number.isNaN(roomId)) {
        return reply.code(400).send({ error: 'Некорректный ID комнаты' })
      }

      const parsed = rateBodySchema.safeParse(JSON.parse(request.body as string))
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Оценка должна быть целым числом от 1 до 10'
        })
      }

      try {
        const result = await rateMediaInRoom({
          roomId,
          userId: request.user.id,
          movieId: parsed.data.movieId,
          mediaType: parsed.data.mediaType,
          rating: parsed.data.rating
        })

        const summary = await getMediaRatingsInRoom(
          roomId,
          parsed.data.movieId,
          parsed.data.mediaType
        )

        // fastify.io?.to(`room_${roomId}`).emit('media_rated', {
        //   roomId,
        //   movieId: parsed.data.movieId,
        //   mediaType: parsed.data.mediaType,
        //   userId: request.user.id,
        //   rating: parsed.data.rating,
        //   average: summary.average,
        //   ratings: summary.ratings
        // })

        return reply.code(200).send({
          rating: result,
          ...summary
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Ошибка сохранения оценки'
        return reply.code(403).send({ error: message })
      }
    }
  )

  fastify.delete<{
    Params: { roomId: string; movieId: string }
    Querystring: { mediaType?: 'movie' | 'tv' }
  }>('/:roomId/ratings/:movieId', async (request, reply) => {
    const roomId = Number(request.params.roomId)
    const movieId = Number(request.params.movieId)
    const mediaType = request.query.mediaType === 'tv' ? 'tv' : 'movie'

    if (Number.isNaN(roomId) || Number.isNaN(movieId)) {
      return reply.code(400).send({ error: 'Некорректные параметры запроса' })
    }

    try {
      await deleteMediaRatingInRoom({
        roomId,
        userId: request.user.id,
        movieId,
        mediaType
      })

      const summary = await getMediaRatingsInRoom(roomId, movieId, mediaType)

      // fastify.io?.to(`room_${roomId}`).emit('media_rated', {
      //   roomId,
      //   movieId,
      //   mediaType,
      //   userId: request.user.id,
      //   rating: null,
      //   average: summary.average,
      //   ratings: summary.ratings
      // })

      return reply.code(200).send(summary)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка удаления оценки'
      return reply.code(403).send({ error: message })
    }
  })

  fastify.get<{
    Params: { roomId: string; movieId: string }
    Querystring: { mediaType?: 'movie' | 'tv' }
  }>('/:roomId/ratings/:movieId', async (request, reply) => {
    const roomId = Number(request.params.roomId)
    const movieId = Number(request.params.movieId)
    const mediaType = request.query.mediaType === 'tv' ? 'tv' : 'movie'

    if (Number.isNaN(roomId) || Number.isNaN(movieId)) {
      return reply.code(400).send({ error: 'Некорректные параметры запроса' })
    }

    if (!isUserInRoom(request.user.id, roomId)) {
      return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
    }

    const summary = await getMediaRatingsInRoom(roomId, movieId, mediaType)
    return reply.code(200).send(summary)
  })

  fastify.get<{ Params: { roomId: string } }>(
    '/:roomId/ratings',
    async (request, reply) => {
      const roomId = Number(request.params.roomId)
      if (Number.isNaN(roomId)) {
        return reply.code(400).send({ error: 'Некорректный ID комнаты' })
      }

      if (!isUserInRoom(request.user.id, roomId)) {
        return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
      }

      const ratings = await getAllRoomRatings(roomId)
      return reply.code(200).send({ ratings })
    }
  )

  fastify.get<{ Params: { roomId: string } }>(
    '/:roomId/recommendations',
    async (request, reply) => {
      const roomId = parseInt(request.params.roomId, 10)
      if (isNaN(roomId) || !isUserInRoom(request.user.id, roomId)) {
        return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
      }

      try {
        const roomItems = await getRoomWatchlist(roomId)
        if (roomItems.length === 0) {
          return reply.code(200).send({ results: [] })
        }

        const existingKeys = new Set(
          roomItems.map((item) => `${item.mediaType ?? 'movie'}:${item.movieId}`)
        )

        const seedItems = roomItems.slice(-5)

        const responses = await Promise.all(
          seedItems.map((item) =>
            item.mediaType === 'tv'
              ? getTvRecommendations(item.movieId, 1)
              : getFilmRecommendations(item.movieId, 1)
          )
        )

        const scoredMap = new Map<string, { item: NormalizedMediaItem; score: number }>()

        for (const rawResponse of responses) {
          const parsedPage = tmdbPaginatedSchema.safeParse(rawResponse)
          if (!parsedPage.success) continue

          for (const rawItem of parsedPage.data.results) {
            const parsedItem = recommendationItemSchema.safeParse(rawItem)
            if (!parsedItem.success) continue

            const media = parsedItem.data
            const key = `${media.mediaType}:${media.movieId}`

            if (existingKeys.has(key)) continue

            const current = scoredMap.get(key)
            if (current) {
              current.score += 1
            } else {
              scoredMap.set(key, { item: media, score: 1 })
            }
          }
        }

        const results = Array.from(scoredMap.values())
          .sort((a, b) => b.score - a.score || b.item.rating - a.item.rating)
          .slice(0, 20)
          .map((entry) => entry.item)

        return reply.code(200).send({ results })
      } catch (error) {
        fastify.log.error(error)
        return reply
          .code(500)
          .send({ error: 'Ошибка при подборе рекомендаций для комнаты' })
      }
    }
  )

  fastify.patch<{
    Params: { roomId: string; movieId: string }
    Body: { status: 'to_watch' | 'watched'; mediaType?: 'movie' | 'tv' }
  }>('/:roomId/watchlist/:movieId/status', async (request, reply) => {
    const roomId = Number(request.params.roomId)
    const movieId = Number(request.params.movieId)

    if (Number.isNaN(roomId) || Number.isNaN(movieId)) {
      return reply.code(400).send({ error: 'Некорректный roomId или movieId' })
    }

    if (!isUserInRoom(request.user.id, roomId)) {
      return reply.code(403).send({ error: 'Нет доступа к этой комнате' })
    }
    console.log('Request body:', request.body)

    const parsedBody = updateStatusBodySchema.safeParse(request.body)
    if (!parsedBody.success) {
      return reply.code(400).send({ error: 'Некорректный статус просмотра' })
    }

    const updatedItem = updateWatchlistItemStatus({
      roomId,
      movieId,
      mediaType: parsedBody.data.mediaType,
      status: parsedBody.data.status
    })

    if (!updatedItem) {
      return reply.code(404).send({ error: 'Фильм не найден в списке комнаты' })
    }

    // fastify.io?.to(`room_${roomId}`).emit('movie_status_updated', {
    //   roomId,
    //   movieId,
    //   mediaType: parsedBody.data.mediaType,
    //   status: updatedItem.status,
    //   updatedByUserId: request.user.id
    // })

    return reply.code(200).send({
      success: true,
      item: updatedItem
    })
  })
}
