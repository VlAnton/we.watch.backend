import argon2 from 'argon2'
import { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { config } from '#config/env.js'
import { createUser, findUserById, findUserByLogin } from '#services/user.service.js'

const registerSchema = z.object({
  username: z.string().trim().min(3, 'Имя пользователя от 3 символов'),
  email: z.string().trim().email('Некорректный email'),
  password: z.string().min(6, 'Пароль должен быть от 6 символов')
})

// Принимает и { email, password }, и { login, password } (вход по почте или никнейму)
const loginSchema = z
  .object({
    email: z.string().trim().min(1).optional(),
    login: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Укажите пароль')
  })
  .refine((data) => Boolean(data.email || data.login), {
    message: 'Укажите email или имя пользователя',
    path: ['email']
  })

const isProd = config.NODE_ENV === 'production'
const SEVEN_DAYS_IN_SECONDS = 60 * 60 * 24 * 7

const baseCookieOptions = {
  path: '/',
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax' as const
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

    const token = fastify.jwt.sign(
      { id: newUser.id, role: newUser.role },
      { expiresIn: '7d' }
    )

    reply.setCookie('token', token, {
      ...baseCookieOptions,
      maxAge: SEVEN_DAYS_IN_SECONDS
    })

    return reply.code(201).send({
      success: true,
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        role: newUser.role
      }
    })
  })

  fastify.post('/login', async (request, reply) => {
    const parse = loginSchema.safeParse(request.body)
    if (!parse.success) {
      return reply.code(400).send({ error: parse.error.issues })
    }

    const identifier = (parse.data.email ?? parse.data.login)!
    const { password } = parse.data

    const user = await findUserByLogin(identifier)
    if (!user) {
      return reply.code(401).send({ error: 'Неверная почта/логин или пароль' })
    }

    const isValid = await argon2.verify(user.passwordHash, password)
    if (!isValid) {
      return reply.code(401).send({ error: 'Неверная почта/логин или пароль' })
    }

    const token = fastify.jwt.sign({ id: user.id, role: user.role }, { expiresIn: '7d' })

    reply.setCookie('token', token, {
      ...baseCookieOptions,
      maxAge: SEVEN_DAYS_IN_SECONDS
    })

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
    const user = await findUserById(request.user.id)
    if (!user) {
      reply.clearCookie('token', baseCookieOptions)
      return reply.code(401).send({ error: 'Пользователь не найден' })
    }

    return reply.send({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    })
  })

  fastify.post('/logout', async (_request, reply) => {
    reply.clearCookie('token', baseCookieOptions)
    return reply.send({ success: true, message: 'Выход выполнен' })
  })
}
