import fastifyCookie from '@fastify/cookie'
import fastifyJwt from '@fastify/jwt'
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'

import { config } from '#config/env.js'

async function authPluginInit(fastify: FastifyInstance) {
  await fastify.register(fastifyCookie)

  await fastify.register(fastifyJwt, {
    secret: config.JWT_SECRET || 'your_jwt_secret_here',
    cookie: {
      cookieName: 'token',
      signed: false
    },
    sign: {
      expiresIn: '7d'
    }
  })

  fastify.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        await request.jwtVerify()
      } catch {
        return reply.code(401).send({ error: 'Требуется аутентификация' })
      }
    }
  )
}

export const authPlugin = fp(authPluginInit)
