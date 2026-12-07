import { Router } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { makeMediaUploader } from "../../shared/multer.ts";
import { detectFileSignature } from "../../shared/file-signatures.ts";
import { saveUploadedVideo } from "../../shared/video-processor.ts";
import { getIo, isUserOnline } from "../../sockets/socket.server.ts";
import { createNotification } from "../notifications/notifications.service.ts";
import { isBlockedBetween } from "../posts/visibility.ts";

export const messagingRouter = Router();

const MSG_DIR = path.resolve(process.cwd(), "uploads", "messages");
const DELETE_FOR_ALL_MS = 15 * 60 * 1000;

const uploadMessageMedia = makeMediaUploader({
  categories: ["image", "video", "audio"],
  maxBytes: 50 * 1024 * 1024,
  errorPrefix: "Unsupported message attachment",
  optional: true,
});

const createConversationSchema = z.object({
  type: z.enum(["DIRECT", "GROUP"]).default("DIRECT"),
  title: z.string().min(1).max(100).optional(),
  participantUsernames: z.array(z.string().min(1)).min(1).max(49),
});

messagingRouter.use(requireAuth);

messagingRouter.get("/", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const memberships = await prisma.conversationParticipant.findMany({
      where: { userId, leftAt: null },
      include: {
        conversation: {
          include: {
            participants: {
              where: { leftAt: null },
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    fullName: true,
                    profilePhotoUrl: true,
                    showOnlineStatus: true,
                  },
                },
              },
            },
            messages: {
              where: { deletedForAllAt: null },
              orderBy: { createdAt: "desc" },
              take: 1,
              include: {
                sender: { select: { id: true, username: true, displayName: true } },
              },
            },
          },
        },
      },
      orderBy: { conversation: { updatedAt: "desc" } },
    });

    const items = await Promise.all(
      memberships.map(async (m) => {
        const unreadCount = await prisma.message.count({
          where: {
            conversationId: m.conversationId,
            senderId: { not: userId },
            deletedForAllAt: null,
            reads: { none: { userId } },
            hiddenFor: { none: { userId } },
          },
        });

        const participants = m.conversation.participants.map((p) => ({
          ...p.user,
          role: p.role,
          online: p.user.showOnlineStatus ? isUserOnline(p.user.id) : false,
        }));

        return {
          id: m.conversation.id,
          type: m.conversation.type,
          title: m.conversation.title,
          lastMessageAt: m.conversation.lastMessageAt,
          lastMessage: m.conversation.messages[0] ?? null,
          unreadCount,
          participants,
        };
      }),
    );

    items.sort((a, b) => {
      const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return tb - ta;
    });

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

messagingRouter.post("/", requireVerified, async (req, res, next) => {
  try {
    const parsed = createConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }

    const userId = req.user!.id;
    const usernames = Array.from(new Set(parsed.data.participantUsernames));
    const targets = await prisma.user.findMany({
      where: { username: { in: usernames }, status: "ACTIVE", deletedAt: null },
      select: { id: true, username: true, messagePrivacy: true },
    });

    if (targets.length === 0) {
      return res.status(404).json({ error: { message: "No valid recipients found", status: 404 } });
    }

    if (parsed.data.type === "DIRECT") {
      const other = targets.find((t) => t.id !== userId);
      if (!other) {
        return res.status(400).json({ error: { message: "Cannot start direct chat with yourself", status: 400 } });
      }
      if (await isBlockedBetween(userId, other.id)) {
        return res.status(403).json({ error: { message: "Messaging is blocked between these users", status: 403 } });
      }
      if (other.messagePrivacy === "NOBODY") {
        return res.status(403).json({ error: { message: "Recipient does not accept messages", status: 403 } });
      }
      if (other.messagePrivacy === "FOLLOWERS") {
        const follows = await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: userId, followingId: other.id } },
          select: { status: true },
        });
        if (!follows || follows.status !== "accepted") {
          return res.status(403).json({ error: { message: "Recipient accepts messages from followers only", status: 403 } });
        }
      }

      const existingDirect = await prisma.conversation.findFirst({
        where: {
          type: "DIRECT",
          AND: [
            { participants: { some: { userId, leftAt: null } } },
            { participants: { some: { userId: other.id, leftAt: null } } },
          ],
        },
        include: {
          participants: {
            include: {
              user: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
            },
          },
        },
      });
      if (existingDirect) {
        return res.status(200).json(existingDirect);
      }

      const created = await prisma.conversation.create({
        data: {
          type: "DIRECT",
          createdById: userId,
          participants: {
            create: [
              { userId, role: "MEMBER" },
              { userId: other.id, role: "MEMBER" },
            ],
          },
        },
        include: {
          participants: {
            include: {
              user: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
            },
          },
        },
      });
      return res.status(201).json(created);
    }

    // GROUP conversation (max 50 participants including creator)
    const uniqueOtherIds = targets.filter((t) => t.id !== userId).map((t) => t.id);
    if (uniqueOtherIds.length + 1 > 50) {
      return res.status(400).json({ error: { message: "Maximum 50 participants in a group chat", status: 400 } });
    }
    const createdGroup = await prisma.conversation.create({
      data: {
        type: "GROUP",
        title: parsed.data.title ?? "Group Chat",
        createdById: userId,
        participants: {
          create: [
            { userId, role: "ADMIN" },
            ...uniqueOtherIds.map((id) => ({ userId: id, role: "MEMBER" })),
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
          },
        },
      },
    });
    return res.status(201).json(createdGroup);
  } catch (err) {
    return next(err);
  }
});

messagingRouter.get("/:id/messages", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conversationId = String(req.params.id);
    const membership = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { leftAt: true },
    });
    if (!membership || membership.leftAt) {
      return res.status(403).json({ error: { message: "Not a conversation participant", status: 403 } });
    }

    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = 30;
    const rows = await prisma.message.findMany({
      where: {
        conversationId,
        hiddenFor: { none: { userId } },
      },
      include: {
        sender: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        reads: { select: { userId: true, readAt: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = page.reverse().map((msg) => ({
      ...msg,
      body: msg.deletedForAllAt ? null : msg.body,
      mediaUrl: msg.deletedForAllAt ? null : msg.mediaUrl,
      deletedForAll: Boolean(msg.deletedForAllAt),
    }));

    return res.status(200).json({ items, nextCursor });
  } catch (err) {
    return next(err);
  }
});

messagingRouter.post("/:id/messages", requireVerified, uploadMessageMedia, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conversationId = String(req.params.id);

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: { where: { leftAt: null }, select: { userId: true } },
      },
    });
    if (!conv || !conv.participants.some((p) => p.userId === userId)) {
      return res.status(403).json({ error: { message: "Not a conversation participant", status: 403 } });
    }

    if (conv.type === "DIRECT") {
      const other = conv.participants.find((p) => p.userId !== userId);
      if (other && (await isBlockedBetween(userId, other.userId))) {
        return res.status(403).json({ error: { message: "Cannot message blocked user", status: 403 } });
      }
    }

    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    let msgType = typeof req.body?.type === "string" ? req.body.type : "TEXT";
    let mediaUrl: string | null = null;

    if (req.file) {
      const sig = detectFileSignature(req.file.buffer);
      if (sig?.kind === "image" || req.file.mimetype.startsWith("image/")) {
        if (req.file.buffer.length > 10 * 1024 * 1024) {
          return res.status(413).json({ error: { message: "Image max size is 10 MB", status: 413 } });
        }
        await fs.mkdir(MSG_DIR, { recursive: true });
        const name = `${crypto.randomUUID()}.jpg`;
        await sharp(req.file.buffer)
          .rotate()
          .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toFile(path.join(MSG_DIR, name));
        mediaUrl = `/uploads/messages/${name}`;
        msgType = "IMAGE";
      } else if (req.file.mimetype.startsWith("audio/") || sig?.kind === "audio") {
        await fs.mkdir(MSG_DIR, { recursive: true });
        const ext = sig?.ext ?? "webm";
        const name = `${crypto.randomUUID()}.${ext}`;
        await fs.writeFile(path.join(MSG_DIR, name), req.file.buffer);
        mediaUrl = `/uploads/messages/${name}`;
        msgType = "VOICE";
      } else {
        const saved = await saveUploadedVideo(req.file.buffer, "messages", sig?.ext ?? "mp4");
        mediaUrl = saved.url;
        msgType = "VIDEO";
      }
    }

    if (!body && !mediaUrl) {
      return res.status(400).json({ error: { message: "Message body or media is required", status: 400 } });
    }
    if (body.length > 2000) {
      return res.status(400).json({ error: { message: "Message max length is 2000 characters", status: 400 } });
    }

    const now = new Date();
    const [message] = await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId,
          senderId: userId,
          type: msgType,
          body: body || null,
          mediaUrl,
        },
        include: {
          sender: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
          reads: { select: { userId: true, readAt: true } },
        },
      }),
      prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      }),
    ]);

    const io = getIo();
    io?.to(`conv:${conversationId}`).emit("message:new", message);

    for (const p of conv.participants) {
      if (p.userId !== userId) {
        io?.to(`user:${p.userId}`).emit("message:new", message);
        if (isUserOnline(p.userId)) {
          io?.to(`user:${userId}`).emit("message:delivered", {
            messageId: message.id,
            conversationId,
          });
        }
        await createNotification({
          recipientId: p.userId,
          actorId: userId,
          type: "NEW_MESSAGE",
          entityType: "conversation",
          entityId: conversationId,
          body: body ? body.slice(0, 100) : `[${msgType}]`,
        });
      }
    }

    return res.status(201).json(message);
  } catch (err) {
    return next(err);
  }
});

messagingRouter.post("/:id/read", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conversationId = String(req.params.id);

    const unread = await prisma.message.findMany({
      where: {
        conversationId,
        senderId: { not: userId },
        reads: { none: { userId } },
      },
      select: { id: true },
    });

    const readAt = new Date();
    if (unread.length > 0) {
      await prisma.messageRead.createMany({
        data: unread.map((m) => ({ messageId: m.id, userId, readAt })),
        skipDuplicates: true,
      });
      await prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: readAt },
      });

      getIo()?.to(`conv:${conversationId}`).emit("message:read", {
        conversationId,
        userId,
        messageIds: unread.map((m) => m.id),
        readAt,
      });
    }

    return res.status(200).json({ marked: unread.length });
  } catch (err) {
    return next(err);
  }
});

messagingRouter.patch("/:id/participants", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conversationId = String(req.params.id);
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { participants: { where: { leftAt: null } } },
    });
    if (!conv || conv.type !== "GROUP") {
      return res.status(404).json({ error: { message: "Group chat not found", status: 404 } });
    }
    const actor = conv.participants.find((p) => p.userId === userId);
    if (!actor || actor.role !== "ADMIN") {
      return res.status(403).json({ error: { message: "Group chat admin required", status: 403 } });
    }
    const action = req.body?.action;
    const username = String(req.body?.username ?? "");
    const target = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!target) return res.status(404).json({ error: { message: "User not found", status: 404 } });

    if (action === "add") {
      if (conv.participants.length >= 50) {
        return res.status(400).json({ error: { message: "Maximum 50 participants", status: 400 } });
      }
      await prisma.conversationParticipant.upsert({
        where: { conversationId_userId: { conversationId, userId: target.id } },
        update: { leftAt: null },
        create: { conversationId, userId: target.id, role: "MEMBER" },
      });
      return res.status(200).json({ added: true });
    }
    if (action === "remove") {
      await prisma.conversationParticipant.updateMany({
        where: { conversationId, userId: target.id },
        data: { leftAt: new Date() },
      });
      return res.status(200).json({ removed: true });
    }
    return res.status(400).json({ error: { message: "Invalid action", status: 400 } });
  } catch (err) {
    return next(err);
  }
});

messagingRouter.delete("/messages/:messageId", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const messageId = String(req.params.messageId);
    const scope = req.query.scope === "all" ? "all" : "me";

    const msg = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, conversationId: true, senderId: true, createdAt: true },
    });
    if (!msg) return res.status(404).json({ error: { message: "Message not found", status: 404 } });

    if (scope === "all") {
      if (msg.senderId !== userId) {
        return res.status(403).json({ error: { message: "Only sender can delete for all", status: 403 } });
      }
      if (Date.now() - msg.createdAt.getTime() > DELETE_FOR_ALL_MS) {
        return res.status(409).json({ error: { message: "15-minute window has passed", status: 409 } });
      }
      await prisma.message.update({
        where: { id: messageId },
        data: { deletedForAllAt: new Date(), body: null, mediaUrl: null },
      });
      getIo()?.to(`conv:${msg.conversationId}`).emit("message:deleted", { messageId, conversationId: msg.conversationId });
      return res.status(200).json({ deletedForAll: true });
    }

    await prisma.messageHidden.upsert({
      where: { messageId_userId: { messageId, userId } },
      update: {},
      create: { messageId, userId },
    });
    return res.status(200).json({ hiddenForMe: true });
  } catch (err) {
    return next(err);
  }
});
