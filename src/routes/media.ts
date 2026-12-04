import { FastifyInstance } from 'fastify'

import { multiMediaItemSchema, tmdbPaginatedSchema } from '#schemas/media.schema.js'
import { getTrendingAll, searchMulti } from '#services/tmdb.service.js'

async function searchMultiMedia(page: number, query: string) {
  const rawResponse = await searchMulti(page, query)
  const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

  if (!parsedResponse.success) {
    throw new Error('Некорректный формат ответа от TMDB')
  }

  const rawData = parsedResponse.data

  const results = rawData.results.flatMap((item) => {
    const parsed = multiMediaItemSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })

  return {
    page: rawData.page,
    total_pages: rawData.total_pages,
    total_results: rawData.total_results,
    results
  }
}

async function getTrendingMultiMedia(page: number) {
  const rawResponse = await getTrendingAll(page)
  const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

  if (!parsedResponse.success) {
    throw new Error('Некорректный формат ответа от TMDB')
  }

  const rawData = parsedResponse.data

  const results = rawData.results.flatMap((item) => {
    const parsed = multiMediaItemSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })

  return {
    page: rawData.page,
    total_pages: rawData.total_pages,
    total_results: rawData.total_results,
    results
  }
}

export async function allMediaRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: { query?: string; page?: string }
  }>('/search', async (request, reply) => {
    const query = request.query.query?.trim()
    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    if (!query) {
      try {
        return await getTrendingMultiMedia(page)
      } catch (error) {
        fastify.log.error(error)
        return reply.code(500).send({ error: 'Ошибка при получении популярных медиа' })
      }
    }

    try {
      return await searchMultiMedia(page, query)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при поиске медиа' })
    }
  })
}
