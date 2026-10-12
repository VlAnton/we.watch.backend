import { FastifyInstance, FastifyPluginOptions } from 'fastify'

import { getFilmDetails, searchFilms } from '#services/kinopoisk.service.js'

export async function filmsRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: {
      keyword?: string
      page?: string
    }
  }>('/search', async (request, reply) => {
    const currentUser = request.user
    fastify.log.info(`Запрос фильмов от пользователя ${currentUser.id}`)

    const { keyword } = request.query
    if (!keyword) {
      return reply.code(400).send({ error: 'Параметр keyword обязателен' })
    }

    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    try {
      const films = await searchFilms(keyword, page)
      return reply.code(200).send(films)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при поиске фильмов' })
    }
  })

  fastify.get<{
    Params: {
      id?: string
    }
  }>('/:id', async (request, reply) => {
    const { id } = request.params
    if (!id) {
      return reply.code(400).send({ error: 'Параметр id обязателен' })
    }

    try {
      const film = await getFilmDetails(parseInt(id, 10))
      return reply.code(200).send(film)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при получении информации о фильме' })
    }
  })
}
