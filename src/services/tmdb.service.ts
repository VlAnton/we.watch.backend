import { config } from '#config/env.js'

export interface TMDBTvShow {
  id: number
  name: string
  original_name: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  first_air_date: string
  vote_average: number
  vote_count: number
  genre_ids: number[]
}

export interface TMDBSearchResponse<T> {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string | number | boolean | undefined> = {}
): Promise<T> {
  const url = new URL(`${config.TMDB_API_URL}${endpoint}`)

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value))
    }
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      accept: 'application/json',
      Authorization: `Bearer ${config.TMDB_API_READ_ACCESS_TOKEN}`
    }
  })

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '')
    throw new Error(
      `Ошибка TMDB API: [${response.status}] ${response.statusText} - ${errorBody}`
    )
  }

  return response.json() as Promise<T>
}

export async function searchFilms(query: string, page = 1) {
  return tmdbFetch('/search/movie', { query, page, language: 'ru-RU' })
}

export async function getFilmDetails(movie_id: number) {
  return tmdbFetch(`/movie/${movie_id}`, {
    language: 'ru-RU',
    append_to_response: 'credits,release_dates'
  })
}

export async function searchTvShows(query: string, page = 1, language = 'ru-RU') {
  return tmdbFetch('/search/tv', {
    query,
    page,
    language,
    include_adult: false
  })
}

export async function searchMulti(page = 1, query: string, language = 'ru-RU') {
  return tmdbFetch('/search/multi', {
    query,
    page,
    language,
    include_adult: false
  })
}

export async function getTvShowDetails(tvId: number, language = 'ru-RU') {
  return tmdbFetch(`/tv/${tvId}`, {
    language,
    append_to_response: 'credits,content_ratings'
  })
}

export async function getPopularFilms(page = 1, language = 'ru-RU') {
  return tmdbFetch<TMDBSearchResponse<unknown>>('/movie/popular', {
    page,
    language
  })
}

export async function getPopularTvShows(page = 1, language = 'ru-RU') {
  return tmdbFetch<TMDBSearchResponse<unknown>>('/tv/popular', {
    page,
    language
  })
}

export async function getTrendingAll(page = 1, language = 'ru-RU') {
  return tmdbFetch<TMDBSearchResponse<unknown>>('/trending/all/week', {
    page,
    language
  })
}

export async function getFilmRecommendations(
  movieId: number,
  page = 1,
  language = 'ru-RU'
) {
  return tmdbFetch<TMDBSearchResponse<unknown>>(`/movie/${movieId}/recommendations`, {
    page,
    language
  })
}

export async function getTvRecommendations(tvId: number, page = 1, language = 'ru-RU') {
  return tmdbFetch<TMDBSearchResponse<unknown>>(`/tv/${tvId}/recommendations`, {
    page,
    language
  })
}
