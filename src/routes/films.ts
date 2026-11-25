import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import z from 'zod'

import {
  getFilmDetails,
  searchFilms,
  TMDBSearchResponse,
  TMDBTvShow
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
function extractAgeRating(releaseDatesResults: any[] = []): string | null {
  const ruRelease = releaseDatesResults.find((r) => r.iso_3166_1 === 'RU')
  const ruCert = ruRelease?.release_dates?.find(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (d: any) => d.certification
  )?.certification
  if (ruCert) return ruCert

  const usRelease = releaseDatesResults.find((r) => r.iso_3166_1 === 'US')
  const usCert = usRelease?.release_dates?.find(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (d: any) => d.certification
  )?.certification
  return usCert || null
}

const getMoviesSchema = z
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

export const movieDetailsSchema = z
  .object({
    id: z.number().int().positive(),
    title: z.string().min(1),
    poster_path: z.string().nullable().optional(),
    overview: z.string().nullable().optional().default(''),
    vote_average: z.number().default(0),
    vote_count: z.number().int().default(0),
    original_title: z.string().default(''),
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
    release_date: z.string().nullable().optional(),
    runtime: z.number().nullable().optional().default(0),
    budget: z.number().nullable().optional().default(0),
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
    release_dates: z
      .object({
        results: z.array(z.any()).default([])
      })
      .optional()
      .default({ results: [] })
  })
  .transform((data) => {
    const crew = data.credits?.crew || []

    return {
      movieId: data.id,
      title: data.title,
      posterPath: data.poster_path ?? null,
      overview: data.overview || 'описание отсутствует',
      rating: Number(data.vote_average.toFixed(1)),
      votes: data.vote_count,
      tagline: data.tagline || '—',
      originalTitle: data.original_title,
      runtimeMinutes: data.runtime?.toString() || '—',
      budgetUsd: data.budget ? '$' + data.budget : '—',
      countries: data.production_countries.map((c) => c.name).join(', ') || '—',
      directors: extractCrewNames(crew, 'Director'),
      genres: data.genres.map((g) => g.name).join(', ') || '—',
      writers: crew
        .filter(
          (m) =>
            m.department === 'Writing' || m.job === 'Screenplay' || m.job === 'Writer'
        )
        .map((m) => m.name)
        .join(', '),
      producers: extractCrewNames(crew, 'Producer'),
      cinematographers: extractCrewNames(crew, 'Director of Photography'),
      editors: extractCrewNames(crew, 'Editor'),
      ageRating: extractAgeRating(data.release_dates?.results),
      cast: (data.credits?.cast || []).slice(0, 10).map((actor) => ({
        id: actor.id,
        name: actor.name
      })),
      releaseDate: data.release_date ?? null,
      mediaType: 'movie'
    }
  })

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
    const queryStr = query.trim() || 'a'

    const pageN = page ? parseInt(page, 10) : 1

    try {
      const films = (await searchFilms(queryStr, pageN)) as TMDBSearchResponse<TMDBTvShow>
      const filmsFormatted = []
      for (let i = 0; i <= films.results.length; i++) {
        const parse = getMoviesSchema.safeParse(films.results[i])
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
      const filmFormatted = movieDetailsSchema.safeParse(film)
      if (!filmFormatted.success) {
        fastify.log.error(filmFormatted.error.issues)
        return reply.code(502).send({
          error: 'Некорректный формат ответа от внешнего сервиса TMDB',
          details: filmFormatted.error.issues
        })
      }

      return reply.code(200).send(filmFormatted)
    } catch (error) {
      fastify.log.error(error)
      return reply.code(500).send({ error: 'Ошибка при получении информации о фильме' })
    }
  })
}
