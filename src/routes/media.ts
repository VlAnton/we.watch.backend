import { FastifyInstance } from 'fastify'

import { multiMediaItemSchema, tmdbPaginatedSchema } from '#schemas/media.schema.js'
import { searchMulti } from '#services/tmdb.service.js'

export async function allMediaRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: { query?: string; page?: string }
  }>('/search', async (request, reply) => {
    const query = request.query.query?.trim() ?? 'a'
    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    if (!query) {
      return reply.code(400).send({ error: 'Параметр query обязателен' })
    }

    try {
      const rawResponse = await searchMulti(query, page)
      const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

      if (!parsedResponse.success) {
        fastify.log.error(parsedResponse.error.issues)
        return reply.code(502).send({ error: 'Некорректный формат ответа от TMDB' })
      }

      const rawData = parsedResponse.data

      const results = rawData.results.flatMap((item) => {
        const parsed = multiMediaItemSchema.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })

      return reply.code(200).send({
        page: rawData.page,
        total_pages: rawData.total_pages,
        total_results: rawData.total_results,
        results
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при общем поиске контента' })
    }
  })
}
