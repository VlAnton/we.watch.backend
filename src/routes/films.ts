import { FastifyInstance, FastifyPluginOptions } from 'fastify'

import { getFilmDetails, searchFilms } from '#services/tmdb.service.js'

export async function filmsRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: {
      query?: string

      page?: string
    }
  }>('/search', async (request, reply) => {
    const currentUser = request.user
    fastify.log.info(`Запрос фильмов от пользователя ${currentUser.id}`)

    const { query } = request.query
    if (!query) {
      return reply.code(400).send({ error: 'Параметр query обязателен' })
    }

    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    try {
      const films = await searchFilms(query, page)
      return reply.code(200).send(films)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при поиске фильмов' })
    }
  })

  fastify.get<{
    Params: {
      movie_id?: string
    }
  }>('/:movie_id', async (request, reply) => {
    const { movie_id } = request.params
    if (!movie_id) {
      return reply.code(400).send({ error: 'Параметр movie_id обязателен' })
    }

    try {
      const film = await getFilmDetails(parseInt(movie_id, 10))
      return reply.code(200).send(film)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при получении информации о фильме' })
    }
  })
}
