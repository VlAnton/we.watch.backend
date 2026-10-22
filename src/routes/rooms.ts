import { FastifyInstance } from 'fastify'
import { z } from 'zod'

import {
  addMovieToWatchlist,
  createRoom,
  getRoomDetails,
  getRoomWatchlist,
  getUserRooms,
  isUserInRoom,
  joinRoomByCode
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

  fastify.get<{
    Querystring: {
      query?: string
    }
  }>('/my', async (request) => {
    const userRooms = getUserRooms(request.user.id, request.query.query)
    return { rooms: userRooms }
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

        fastify.io.to(`room_${roomId}`).emit('movie_added', {
          ...item,
          addedByUserId: request.user.id
        })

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
}
