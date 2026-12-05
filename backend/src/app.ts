import express from "express";
import { healthRouter } from "./routes/health.route.js";
import { notFound } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use("/api", healthRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
