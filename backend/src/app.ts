import { usersRouter } from "./modules/users/users.route.ts";
import { adminRouter } from "./modules/admin/admin.route.ts";
import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { healthRouter } from "./routes/health.route.ts";
import { notFound } from "./middleware/not-found.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { authRouter } from "./modules/auth/auth.route.ts";
import { postsRouter } from "./modules/posts/posts.route.ts";
import { followsRouter } from "./modules/follows/follows.route.ts";
import { commentsRouter } from "./modules/comments/comments.route.ts";
import { feedRouter } from "./modules/feed/feed.route.ts";
import { blocksRouter } from "./modules/blocks/blocks.route.ts";
import { reportsRouter } from "./modules/reports/reports.route.ts";
export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/posts", postsRouter);
  app.use("/api/follows", followsRouter);
  app.use("/api", commentsRouter);
  app.use("/api/feed", feedRouter);
  app.use("/api/blocks", blocksRouter);
  app.use("/api/reports", reportsRouter);
    if (process.env.NODE_ENV !== "production") {
    app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
  }
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
