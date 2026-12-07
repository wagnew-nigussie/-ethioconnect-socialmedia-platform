import express, { Router } from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import path from "node:path";
import { healthRouter } from "./routes/health.route.ts";
import { notFound } from "./middleware/not-found.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { authRouter } from "./modules/auth/auth.route.ts";
import { usersRouter } from "./modules/users/users.route.ts";
import { postsRouter } from "./modules/posts/posts.route.ts";
import { followsRouter } from "./modules/follows/follows.route.ts";
import { commentsRouter } from "./modules/comments/comments.route.ts";
import { feedRouter } from "./modules/feed/feed.route.ts";
import { blocksRouter } from "./modules/blocks/blocks.route.ts";
import { reportsRouter } from "./modules/reports/reports.route.ts";
import { adminRouter } from "./modules/admin/admin.route.ts";
import { notificationsRouter } from "./modules/notifications/notifications.route.ts";
import { albumsRouter } from "./modules/albums/albums.route.ts";
import { reelsRouter } from "./modules/reels/reels.route.ts";
import { storiesRouter } from "./modules/stories/stories.route.ts";
import { audioRouter } from "./modules/audio/audio.route.ts";
import { messagingRouter } from "./modules/messaging/messaging.route.ts";
import { groupsRouter } from "./modules/groups/groups.route.ts";
import { discoverRouter } from "./modules/discover/discover.route.ts";
import { liveRouter } from "./modules/live/live.route.ts";
import { legalRouter } from "./modules/legal/legal.route.ts";
import { listBookmarksController } from "./modules/posts/posts.controller.ts";
import { requireAuth } from "./middleware/require-auth.ts";

function buildApiRouter() {
  const api = Router();
  api.use(healthRouter);
  api.use("/auth", authRouter);
  api.use("/admin", adminRouter);
  api.use("/users", usersRouter);
  api.use("/posts", postsRouter);
  api.get("/bookmarks", requireAuth, listBookmarksController);
  api.use("/follows", followsRouter);
  api.use("/", commentsRouter);
  api.use("/feed", feedRouter);
  api.use("/blocks", blocksRouter);
  api.use("/reports", reportsRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/albums", albumsRouter);
  api.use("/reels", reelsRouter);
  api.use("/stories", storiesRouter);
  api.use("/audio", audioRouter);
  api.use("/conversations", messagingRouter);
  api.use("/groups", groupsRouter);
  api.use("/discover", discoverRouter);
  api.use("/", discoverRouter);
  api.use("/live", liveRouter);
  api.use("/legal", legalRouter);
  return api;
}

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: process.env.CLIENT_URL ?? "http://localhost:5173",
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", service: "ethioconnect-api", timestamp: new Date().toISOString() });
  });

  const apiRouter = buildApiRouter();
  app.use("/api", apiRouter);
  app.use("/api/v1", apiRouter);

  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
