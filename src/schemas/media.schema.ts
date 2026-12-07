import { z } from 'zod'

export const tmdbPaginatedSchema = z.object({
  page: z.number(),
  total_pages: z.number(),
  total_results: z.number(),
  results: z.array(z.unknown())
})

export const tvItemSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    poster_path: z.string().nullable().optional(),
    first_air_date: z.string().nullable().optional(),
    vote_average: z.number().default(0)
  })
  .transform((data) => ({
    id: data.id,
    movieId: data.id,
    mediaType: 'tv' as const,
    title: data.name,
    posterPath: data.poster_path ?? null,
    releaseDate: data.first_air_date ?? null,
    rating: Number(data.vote_average.toFixed(1))
  }))

export const multiMediaItemSchema = z
  .object({
    id: z.number().int().positive(),
    media_type: z.enum(['movie', 'tv']),
    title: z.string().optional(),
    name: z.string().optional(),
    poster_path: z.string().nullable().optional(),
    release_date: z.string().nullable().optional(),
    first_air_date: z.string().nullable().optional(),
    vote_average: z.number().default(0)
  })
  .refine((data) => Boolean(data.title || data.name), {
    message: 'Отсутствует название фильма или сериала'
  })
  .transform((data) => ({
    id: data.id,
    movieId: data.id,
    mediaType: data.media_type,
    title: (data.media_type === 'movie' ? data.title : data.name)!,
    posterPath: data.poster_path ?? null,
    releaseDate:
      (data.media_type === 'movie' ? data.release_date : data.first_air_date) ?? null,
    rating: Number(data.vote_average.toFixed(1))
  }))

// src/schemas/media.schema.ts

export const recommendationItemSchema = z
  .object({
    id: z.number().int().positive(),
    media_type: z.enum(['movie', 'tv']).optional(),
    title: z.string().optional(),
    name: z.string().optional(),
    poster_path: z.string().nullable().optional(),
    release_date: z.string().nullable().optional(),
    first_air_date: z.string().nullable().optional(),
    vote_average: z.number().default(0)
  })
  .refine((data) => Boolean(data.title || data.name), {
    message: 'Отсутствует название'
  })
  .transform((data) => {
    const mediaType = data.media_type ?? (data.title ? 'movie' : 'tv')
    return {
      id: data.id,
      movieId: data.id,
      mediaType,
      title: (mediaType === 'movie' ? data.title : data.name)!,
      posterPath: data.poster_path ?? null,
      releaseDate:
        (mediaType === 'movie' ? data.release_date : data.first_air_date) ?? null,
      rating: Number(data.vote_average.toFixed(1))
    }
  })

export type NormalizedMediaItem = z.infer<typeof recommendationItemSchema>
