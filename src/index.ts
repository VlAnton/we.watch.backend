import cors from '@fastify/cors'
import Fastify from 'fastify'

import { config } from '#config/env.js'
import { authPlugin } from '#plugins/auth.js'
import { socketPlugin } from '#plugins/socket.js'
import { apiRouter } from '#routes/index.js'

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
const allowedOrigins = config.CORS_ORIGIN.split(',').map((origin) => origin.trim())

async function bootstrap() {
  try {
    await app.register(socketPlugin)
    await app.register(authPlugin)
    await app.register(apiRouter, { prefix: '/api' })
    await app.register(cors, {
      origin: (origin, cb) => {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          origin.endsWith('.vercel.app')
        ) {
          cb(null, true)
          return
        }
        cb(new Error('Not allowed by CORS'), false)
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
    })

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
