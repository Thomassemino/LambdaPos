import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { connectDatabase, disconnectDatabase } from "./config/database";
import { logger } from "./config/logger";

async function bootstrap() {
  await connectDatabase();
  const app = createApp();
  const server = createServer(app);
  server.listen(env.PORT, () => logger.info({ port: env.PORT }, "LambdaPOS API escuchando"));

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Cerrando API");
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

void bootstrap().catch((error) => {
  logger.fatal({ error }, "No se pudo iniciar LambdaPOS API");
  process.exit(1);
});
