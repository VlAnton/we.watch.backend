import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import z from 'zod'

import {
  getFilmDetails,
  searchFilms,
  TMDBSearchResponse,
  TMDBTvShow
} from '#services/tmdb.service.js'

const getMovieSchema = z
  .object({
    id: z.number().int().positive(),
    title: z.string().min(1),
    poster_path: z.string().nullable().optional()
  })
  .transform((data) => ({
    movieId: data.id,
    title: data.title,
    posterPath: data.poster_path ?? null
  }))

export async function filmsRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: {
      query: string

      page?: string
    }
  }>('/search', async (request, reply) => {
    const currentUser = request.user
    fastify.log.info(`Запрос фильмов от пользователя ${currentUser.id}`)

    const { query, page } = request.query
    const queryStr = query ?? 'a'

    const pageN = page ? parseInt(page, 10) : 1

    try {
      const films = (await searchFilms(queryStr, pageN)) as TMDBSearchResponse<TMDBTvShow>
      const filmsFormatted = []
      for (let i = 0; i <= films.results.length; i++) {
        const parse = getMovieSchema.safeParse(films.results[i])
        if (!parse.success) continue
        filmsFormatted.push(parse.data)
      }

      return reply.code(200).send({ ...films, results: filmsFormatted })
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
