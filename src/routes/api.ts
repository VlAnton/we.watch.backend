import { FastifyInstance, FastifyPluginOptions } from 'fastify'

export async function apiRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() }
  })

  fastify.post<{ Body: { pairId: string; movieId: number; title: string } }>(
    '/movies/notify',
    async (request, reply) => {
      const { pairId, movieId, title } = request.body

      fastify.io.to(`pair_${pairId}`).emit('movie_added', {
        movieId,
        title,
        addedAt: new Date().toISOString()
      })

      return reply.code(200).send({ success: true, message: 'Событие отправлено' })
    }
  )
}
