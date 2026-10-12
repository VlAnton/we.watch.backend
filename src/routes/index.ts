import { FastifyInstance } from 'fastify'

import { authRoutes } from './auth.js'
import { filmsRoutes } from './films.js'
import { roomsRoutes } from './rooms.js'

export async function apiRouter(fastify: FastifyInstance) {
  await fastify.register(filmsRoutes, { prefix: '/films' })
  await fastify.register(authRoutes, { prefix: '/auth' })
  await fastify.register(roomsRoutes, { prefix: '/rooms' })
}
