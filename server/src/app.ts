import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { requestId } from "./middlewares/request-id";
import { errorHandler, notFound } from "./middlewares/error-handler";
import { openApiSpec } from "./docs/openapi";
import { authRouter } from "./modules/auth/auth.routes";
import { cashRouter } from "./modules/cash/cash.routes";
import { catalogRouter } from "./modules/catalog/catalog.routes";
import { customersRouter } from "./modules/customers/customers.routes";
import { exportsRouter } from "./modules/exports/exports.routes";
import { healthRouter, observeHttp } from "./modules/health/health.routes";
import { promotionsRouter } from "./modules/promotions/promotions.routes";
import { reportsRouter } from "./modules/reports/reports.routes";
import { salesRouter } from "./modules/sales/sales.routes";
import { settingsRouter } from "./modules/settings/settings.routes";
import { syncRouter } from "./modules/sync/sync.routes";
import { tenantsRouter } from "./modules/tenants/tenants.routes";
import { usersRouter } from "./modules/users/users.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(","), credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  app.use((req, res, next) => {
    const start = performance.now();
    res.on("finish", () => observeHttp(req.method, req.route?.path ?? req.path, res.statusCode, performance.now() - start));
    next();
  });

  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get("/api/openapi.json", (_req, res) => res.json(openApiSpec));

  app.use("/api", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/tenants", tenantsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api", catalogRouter);
  app.use("/api", customersRouter);
  app.use("/api", cashRouter);
  app.use("/api", salesRouter);
  app.use("/api", promotionsRouter);
  app.use("/api", reportsRouter);
  app.use("/api", exportsRouter);
  app.use("/api", settingsRouter);
  app.use("/api", syncRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
