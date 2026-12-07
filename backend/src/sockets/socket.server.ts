import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifyAccessToken } from "../modules/auth/tokens.ts";
import { prisma } from "../db/prisma.ts";
import { logger } from "../shared/logger.ts";

let ioInstance: Server | null = null;
const onlineSockets = new Map<string, Set<string>>();

export function getIo(): Server | null {
  return ioInstance;
}

export function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId);
  return Boolean(set && set.size > 0);
}

export function initializeSocketServer(httpServer: HttpServer) {
  const clientOrigin = process.env.CLIENT_URL ?? "http://localhost:5173";
  const io = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === "string"
          ? socket.handshake.auth.token
          : typeof socket.handshake.headers.authorization === "string" &&
              socket.handshake.headers.authorization.startsWith("Bearer ")
            ? socket.handshake.headers.authorization.slice(7)
            : "";

      if (!authToken) {
        return next(new Error("Authentication required"));
      }
      const payload = await verifyAccessToken(authToken);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, status: true, showOnlineStatus: true },
      });
      if (!user || user.status !== "ACTIVE") {
        return next(new Error("Account not active"));
      }
      socket.data.userId = user.id;
      socket.data.role = user.role;
      socket.data.showOnlineStatus = user.showOnlineStatus;
      return next();
    } catch {
      return next(new Error("Invalid token"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.userId as string;
    const userRoom = `user:${userId}`;
    socket.join(userRoom);

    let set = onlineSockets.get(userId);
    if (!set) {
      set = new Set();
      onlineSockets.set(userId, set);
    }
    set.add(socket.id);

    if (socket.data.showOnlineStatus) {
      io.emit("presence:update", { userId, online: true });
    }

    socket.on("conversation:join", async (payload: { conversationId?: string }) => {
      if (!payload?.conversationId) return;
      const member = await prisma.conversationParticipant.findUnique({
        where: {
          conversationId_userId: {
            conversationId: payload.conversationId,
            userId,
          },
        },
        select: { leftAt: true },
      });
      if (member && !member.leftAt) {
        socket.join(`conv:${payload.conversationId}`);
      }
    });

    socket.on("typing:start", (payload: { conversationId?: string }) => {
      if (!payload?.conversationId) return;
      socket.to(`conv:${payload.conversationId}`).emit("typing:start", {
        conversationId: payload.conversationId,
        userId,
      });
    });

    socket.on("typing:stop", (payload: { conversationId?: string }) => {
      if (!payload?.conversationId) return;
      socket.to(`conv:${payload.conversationId}`).emit("typing:stop", {
        conversationId: payload.conversationId,
        userId,
      });
    });

    socket.on("live:join", (payload: { streamId?: string }) => {
      if (!payload?.streamId) return;
      socket.join(`live:${payload.streamId}`);
    });

    socket.on("live:leave", (payload: { streamId?: string }) => {
      if (!payload?.streamId) return;
      socket.leave(`live:${payload.streamId}`);
    });

    socket.on("disconnect", () => {
      const current = onlineSockets.get(userId);
      if (current) {
        current.delete(socket.id);
        if (current.size === 0) {
          onlineSockets.delete(userId);
          if (socket.data.showOnlineStatus) {
            io.emit("presence:update", { userId, online: false });
          }
        }
      }
    });
  });

  ioInstance = io;
  logger.info("Socket.IO server initialized");
  return io;
}
