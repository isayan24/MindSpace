// Enable JSON serialization of native BigInt values (e.g. from Prisma Object.sizeBytes)
if (!('toJSON' in BigInt.prototype)) {
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    value: function () {
      const num = Number(this);
      return Number.isSafeInteger(num) ? num : this.toString();
    },
    writable: true,
    configurable: true,
  });
}

import { buildApp } from './app.js';
import { env } from './config/env.js';
import { closeRedisClient } from './core/redis/client.js';
import { flushPendingVisits, startVisitsFlusher, stopVisitsFlusher } from './modules/visits/index.js';

async function start() {
  const app = await buildApp();
  startVisitsFlusher(app.log);

  const signals = ['SIGINT', 'SIGTERM'];
  for (const signal of signals) {
    process.on(signal, async () => {
      app.log.info(`Received ${signal}, gracefully shutting down...`);
      try {
        stopVisitsFlusher();
        await flushPendingVisits().catch((err) => {
          app.log.error(err, 'Failed to flush pending visits during shutdown');
        });
        await app.close();
        await closeRedisClient();
        process.exit(0);
      } catch (err) {
        app.log.error(err, 'Error during shutdown');
        process.exit(1);
      }
    });
  }

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`🚀 Fastify API server running on http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
