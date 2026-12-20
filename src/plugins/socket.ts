import { FastifyInstance } from 'fastify'
import { Server, Socket } from 'socket.io'

import { config } from '#config/env.js'
import { isUserInRoom } from '#services/room.service.js'

declare module 'fastify' {
  interface FastifyInstance {
    io: Server
  }
}

export async function socketPlugin(fastify: FastifyInstance) {
  const io = new Server(fastify.server, {
    cors: {
      origin: config.CORS_ORIGIN,
      credentials: true
    }
  })

  const parseCookie = (cookieHeader?: string) => {
    if (!cookieHeader) return {}
    return Object.fromEntries(
      cookieHeader.split('; ').map((c) => {
        const [key, ...v] = c.split('=')
        return [key, decodeURIComponent(v.join('='))]
      })
    )
  }

  io.use((socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '')

    if (!token) {
      return next(new Error('Требуется токен авторизации'))
    }

    try {
      const decoded = fastify.jwt.verify<{ id: number; role: 'user' | 'admin' }>(token)
      socket.data.user = decoded
      next()
    } catch {
      next(new Error('Невалидный токен'))
    }
  })

  io.use((socket: Socket, next) => {
    const cookies = parseCookie(socket.handshake.headers.cookie)
    const token = cookies.token

    if (!token) {
      return next(new Error('Требуется авторизация (кука не найдена)'))
    }

    try {
      const decoded = fastify.jwt.verify<{ id: number; role: 'user' | 'admin' }>(token)
      socket.data.user = decoded
      next()
    } catch {
      next(new Error('Невалидная сессия'))
    }
  })

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user

    socket.on('join_room', async (roomId: number) => {
      if (await isUserInRoom(user.id, Number(roomId))) {
        socket.join(`room_${roomId}`)
        fastify.log.info(`Пользователь ${user.id} присоединился к сокету room_${roomId}`)
      } else {
        socket.emit('error', 'Нет доступа к комнате')
      }
    })
  })

  fastify.decorate('io', io)

  fastify.addHook('onClose', (instance, done) => {
    instance.io.close()
    done()
  })
}
