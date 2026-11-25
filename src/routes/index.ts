import { FastifyInstance } from 'fastify'

import { authRoutes } from './auth.js'
import { filmsRoutes } from './films.js'
import { allMediaRoutes } from './media.js'
import { roomsRoutes } from './rooms.js'
import { tvRoutes } from './tv.js'

export async function apiRouter(fastify: FastifyInstance) {
  await fastify.register(filmsRoutes, { prefix: '/films' })
  await fastify.register(authRoutes, { prefix: '/auth' })
  await fastify.register(roomsRoutes, { prefix: '/rooms' })
  await fastify.register(allMediaRoutes, { prefix: '/media' })
  await fastify.register(tvRoutes, { prefix: '/tv' })
}
