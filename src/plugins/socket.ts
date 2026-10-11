import { FastifyInstance } from 'fastify'
import { Server, Socket } from 'socket.io'

export async function socketPlugin(fastify: FastifyInstance) {
  const io = new Server(fastify.server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  })

  io.on('connection', (socket: Socket) => {
    fastify.log.info(`Клиент подключен: ${socket.id}`)

    // Обработка подключения пользователя к комнате пары
    socket.on('join_pair_room', (pairId: string) => {
      socket.join(`pair_${pairId}`)
      fastify.log.info(`Сокет ${socket.id} вошел в комнату pair_${pairId}`)
    })

    socket.on('disconnect', () => {
      fastify.log.info(`Клиент отключен: ${socket.id}`)
    })
  })

  fastify.decorate('io', io)

  fastify.addHook('onClose', (instance, done) => {
    instance.io.close()
    done()
  })
}
