import { FastifyInstance } from 'fastify'
import { z } from 'zod'

import {
  recommendationItemSchema,
  tmdbPaginatedSchema,
  tvItemSchema
} from '#schemas/media.schema.js'
import {
  getPopularTvShows,
  getTvRecommendations,
  getTvShowDetails,
  searchTvShows
} from '#services/tmdb.service.js'

function extractCrewNames(
  crew: Array<{ name: string; job: string; department?: string }>,
  job: string
) {
  return (
    crew
      .filter((member) => member.job.toLowerCase() === job.toLowerCase())
      .map((member) => member.name)
      .join(', ') || '—'
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractTvAgeRating(contentRatingsResults: any[] = []): string | null {
  const ruRating = contentRatingsResults.find((r) => r.iso_3166_1 === 'RU')?.rating
  if (ruRating) return ruRating

  const usRating = contentRatingsResults.find((r) => r.iso_3166_1 === 'US')?.rating
  return usRating || null
}

export const getTvShowsSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    poster_path: z.string().nullable().optional()
  })
  .transform((data) => ({
    movieId: data.id,
    title: data.name,
    posterPath: data.poster_path ?? null,
    mediaType: 'tv' as const
  }))

export const tvDetailsSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    poster_path: z.string().nullable().optional(),
    overview: z.string().nullable().optional().default(''),
    vote_average: z.number().default(0),
    vote_count: z.number().int().default(0),
    original_name: z.string().default(''),
    tagline: z.string().nullable().optional().default(''),
    genres: z
      .array(
        z.object({
          id: z.number().int().positive(),
          name: z.string()
        })
      )
      .default([]),
    production_countries: z
      .array(
        z.object({
          name: z.string(),
          iso_3166_1: z.string()
        })
      )
      .default([]),
    first_air_date: z.string().nullable().optional(),
    episode_run_time: z.array(z.number()).optional().default([]),
    number_of_seasons: z.number().int().optional().default(0),
    number_of_episodes: z.number().int().optional().default(0),
    created_by: z
      .array(
        z.object({
          id: z.number(),
          name: z.string()
        })
      )
      .optional()
      .default([]),
    credits: z
      .object({
        cast: z
          .array(
            z.object({
              id: z.number(),
              name: z.string(),
              character: z.string().default(''),
              profile_path: z.string().nullable().optional()
            })
          )
          .default([]),
        crew: z
          .array(
            z.object({
              id: z.number(),
              name: z.string(),
              job: z.string().default(''),
              department: z.string().default('')
            })
          )
          .default([])
      })
      .optional()
      .default({ cast: [], crew: [] }),
    content_ratings: z
      .object({
        results: z.array(z.any()).default([])
      })
      .optional()
      .default({ results: [] })
  })
  .transform((data) => {
    const crew = data.credits?.crew || []
    const creators = data.created_by.map((c) => c.name).join(', ')
    const episodeRuntime = data.episode_run_time[0]

    return {
      movieId: data.id,
      title: data.name,
      posterPath: data.poster_path ?? null,
      overview: data.overview || 'описание отсутствует',
      rating: Number(data.vote_average.toFixed(1)),
      votes: data.vote_count,
      tagline: data.tagline || '—',
      originalTitle: data.original_name,
      runtimeMinutes: episodeRuntime ? episodeRuntime.toString() : '—',
      budgetUsd: '—',
      seasonsCount: data.number_of_seasons,
      episodesCount: data.number_of_episodes,
      countries: data.production_countries.map((c) => c.name).join(', ') || '—',
      directors: creators || extractCrewNames(crew, 'Director'),
      genres: data.genres.map((g) => g.name).join(', ') || '—',
      writers:
        crew
          .filter(
            (m) =>
              m.department === 'Writing' || m.job === 'Screenplay' || m.job === 'Writer'
          )
          .map((m) => m.name)
          .join(', ') || '—',
      producers:
        extractCrewNames(crew, 'Executive Producer') !== '—'
          ? extractCrewNames(crew, 'Executive Producer')
          : extractCrewNames(crew, 'Producer'),
      cinematographers: extractCrewNames(crew, 'Director of Photography'),
      editors: extractCrewNames(crew, 'Editor'),
      ageRating: extractTvAgeRating(data.content_ratings?.results),
      cast: (data.credits?.cast || []).slice(0, 10).map((actor) => ({
        id: actor.id,
        name: actor.name
      })),
      releaseDate: data.first_air_date ?? null,
      mediaType: 'tv' as const
    }
  })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getTrendingTvShows(page: number, fastify: FastifyInstance, reply: any) {
  const rawResponse = await getPopularTvShows(page)
  const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

  if (!parsedResponse.success) {
    fastify.log.error(parsedResponse.error.issues)
    return reply.code(502).send({ error: 'Некорректный формат ответа от TMDB' })
  }

  const rawData = parsedResponse.data

  const results = rawData.results.flatMap((item) => {
    const parsed = tvItemSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
  return [rawData, results]
}

export async function tvRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{
    Querystring: { query?: string; page?: string }
  }>('/search', async (request, reply) => {
    const query = request.query.query?.trim() ?? ''
    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    if (!query) {
      try {
        const [rawData, results] = await getTrendingTvShows(page, fastify, reply)
        return reply.code(200).send({
          page: rawData.page,
          total_pages: rawData.total_pages,
          total_results: rawData.total_results,
          results
        })
      } catch (error) {
        fastify.log.error(error)
        return reply.code(500).send({ error: 'Ошибка при получении популярных сериалов' })
      }
    }

    try {
      const rawResponse = await searchTvShows(query, page)
      const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

      if (!parsedResponse.success) {
        fastify.log.error(parsedResponse.error.issues)
        return reply.code(502).send({ error: 'Некорректный формат ответа от TMDB' })
      }

      const rawData = parsedResponse.data

      const results = rawData.results.flatMap((item) => {
        const parsed = tvItemSchema.safeParse(item)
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
      return reply.code(500).send({ error: 'Ошибка при поиске сериалов' })
    }
  })

  fastify.get<{ Params: { tv_id?: string } }>('/:tv_id', async (request, reply) => {
    const { tv_id } = request.params
    if (!tv_id) {
      return reply.code(400).send({ error: 'Параметр tv_id обязателен' })
    }

    try {
      const show = await getTvShowDetails(parseInt(tv_id, 10))
      const showFormatted = tvDetailsSchema.safeParse(show)
      if (!showFormatted.success) {
        fastify.log.error(showFormatted.error.issues)
        return reply.code(502).send({
          error: 'Некорректный формат ответа от внешнего сервиса TMDB',
          details: showFormatted.error.issues
        })
      }

      return reply.code(200).send(showFormatted)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при получении информации о сериале' })
    }
  })

  fastify.get<{
    Params: { movie_id: string }
    Querystring: { page?: string }
  }>('/:movie_id/recommendations', async (request, reply) => {
    const movieId = parseInt(request.params.movie_id, 10)
    const page = request.query.page ? parseInt(request.query.page, 10) : 1

    if (isNaN(movieId)) {
      return reply.code(400).send({ error: 'Некорректный movie_id' })
    }

    try {
      const rawResponse = await getTvRecommendations(movieId, page)
      const parsedResponse = tmdbPaginatedSchema.safeParse(rawResponse)

      if (!parsedResponse.success) {
        return reply.code(502).send({ error: 'Некорректный формат ответа от TMDB' })
      }

      const results = parsedResponse.data.results.flatMap((item) => {
        const parsed = recommendationItemSchema.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })

      return reply.code(200).send({
        page: parsedResponse.data.page,
        total_pages: parsedResponse.data.total_pages,
        total_results: parsedResponse.data.total_results,
        results
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при получении рекомендаций' })
    }
  })
}
