import argon2 from 'argon2'
import { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { config } from '#config/env.js'
import { createUser, findUserByLogin } from '#services/user.service.js'

const registerSchema = z.object({
  username: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(6)
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string()
})

const isProd = config.NODE_ENV === 'production'

const SEVEN_DAYS_IN_SECONDS = 60 * 60 * 24 * 7

const cookieOptions = {
  path: '/',
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax' as const,
  maxAge: SEVEN_DAYS_IN_SECONDS
}

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post('/register', async (request, reply) => {
    const parse = registerSchema.safeParse(request.body)
    if (!parse.success) {
      return reply.code(400).send({ error: parse.error.issues })
    }

    const { username, email, password } = parse.data

    const existingUser =
      (await findUserByLogin(email)) || (await findUserByLogin(username))
    if (existingUser) {
      return reply.code(409).send({
        error: 'Пользователь с таким email или именем уже существует'
      })
    }

    const passwordHash = await argon2.hash(password)

    const newUser = await createUser({
      username,
      email,
      passwordHash,
      role: 'user'
    })

    const token = fastify.jwt.sign({
      id: newUser.id,
      role: newUser.role
    })

    reply.setCookie('token', token, cookieOptions)

    return reply.code(201).send({
      success: true,
      user: newUser
    })
  })

  fastify.post('/login', async (request, reply) => {
    const parse = loginSchema.safeParse(request.body)
    if (!parse.success) {
      return reply.code(400).send({ error: parse.error.issues })
    }

    const { email, password } = parse.data

    const user = await findUserByLogin(email)
    if (!user) {
      return reply.code(401).send({ error: 'Неверная почта или пароль' })
    }

    const isValid = await argon2.verify(user.passwordHash, password)
    if (!isValid) {
      return reply.code(401).send({ error: 'Неверная почта или пароль' })
    }

    const token = fastify.jwt.sign({
      id: user.id,
      role: user.role
    })

    reply.setCookie('token', token, cookieOptions)

    return reply.send({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    })
  })

  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    return reply.send({ user: request.user })
  })

  fastify.post('/logout', async (_request, reply) => {
    reply.clearCookie('token', cookieOptions)
    console.log('User logged out, token cookie cleared')
    return reply.send({ success: true, message: 'Выход выполнен' })
  })
}
