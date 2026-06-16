import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "./logger";

export async function connectDatabase() {
  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info({ database: mongoose.connection.name }, "MongoDB conectado");
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  logger.info("MongoDB desconectado");
}

mongoose.connection.on("error", (error) => {
  logger.error({ error }, "Error de MongoDB");
});
