import mongoose from "mongoose";
import { Router } from "express";
import client from "prom-client";
import { ok } from "../../utils/response";

const router = Router();
const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpHistogram = new client.Histogram({
  name: "lambdapos_http_request_duration_ms",
  help: "Duracion de requests HTTP en ms",
  labelNames: ["method", "route", "status"],
  buckets: [50, 100, 250, 500, 1000, 2500],
});
register.registerMetric(httpHistogram);

export function observeHttp(method: string, route: string, status: number, durationMs: number) {
  httpHistogram.labels(method, route, String(status)).observe(durationMs);
}

router.get("/health", (_req, res) => {
  return ok(res, {
    status: "ok",
    mongo: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

router.get("/metrics", async (_req, res) => {
  res.setHeader("content-type", register.contentType);
  return res.send(await register.metrics());
});

export { router as healthRouter };
