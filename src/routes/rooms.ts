import { FastifyInstance } from 'fastify'
import { z } from 'zod'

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
  removeMovieFromWatchlist
} from '#services/room.service.js'

const createRoomSchema = z.object({
  name: z.string().min(1, 'Укажите название комнаты')
})

const joinRoomSchema = z.object({
  code: z.string().min(1, 'Укажите код комнаты')
})

const addMovieSchema = z.object({
  movieId: z.number().int().positive(),
  title: z.string().min(1),
  posterPath: z.string().nullable().optional()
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

    const result = deleteRoom(roomId, request.user.id)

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

      const result = leaveRoom(roomId, request.user.id)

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
          addedBy: request.user.id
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
}
