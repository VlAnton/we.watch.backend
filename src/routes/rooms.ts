import { FastifyInstance, FastifyPluginOptions } from 'fastify'

export async function roomsRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.post<{ Body: { pairId: string; movieId: number; title: string } }>(
    '/notify',
    async (request, reply) => {
      const { pairId, movieId, title } = request.body

      fastify.io.to(`room_${pairId}`).emit('movie_added', {
        movieId,
        title,
        addedAt: new Date().toISOString()
      })

      return reply.code(200).send({ success: true, message: 'Событие отправлено' })
    }
  )
}
