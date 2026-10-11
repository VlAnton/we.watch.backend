import Fastify from 'fastify'
import { config } from '#config/env.js'
import { socketPlugin } from '#plugins/socket.js'
import { apiRoutes } from '#routes/api.js'

const isDev = config.NODE_ENV === 'development'

const app = Fastify({
  logger: isDev
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            translateTime: 'HH:MM:ss Z',
            ignore: 'pid,hostname'
          }
        }
      }
    : true
})

async function bootstrap() {
  try {
    // 1. Подключаем WebSocket сервер на Socket.io
    await app.register(socketPlugin)

    // 2. Подключаем роуты API с префиксом /api
    await app.register(apiRoutes, { prefix: '/api' })

    // 3. Запуск сервера с параметрами из env
    await app.listen({
      port: config.PORT,
      host: config.HOST
    })

    app.log.info(`Сервер запущен на http://${config.HOST}:${config.PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

bootstrap()
