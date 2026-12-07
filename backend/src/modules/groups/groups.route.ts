import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { audit } from "../auth/audit.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export const groupsRouter = Router();

const createGroupSchema = z.object({
  name: z.string().min(3).max(60),
  slug: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only")
    .optional(),
  description: z.string().max(1000).optional(),
  rules: z.string().max(5000).optional(),
  privacy: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
});

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || `group-${Date.now()}`;
}

groupsRouter.get("/", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const onlyMine = req.query.my === "true" && viewerId;

    const groups = await prisma.group.findMany({
      where: {
        deletedAt: null,
        ...(onlyMine
          ? { members: { some: { userId: viewerId!, status: "ACTIVE" } } }
          : { privacy: "PUBLIC" }),
      },
      include: {
        owner: { select: { id: true, username: true, displayName: true } },
        ...(viewerId
          ? { members: { where: { userId: viewerId }, select: { role: true, status: true } } }
          : {}),
      },
      orderBy: [{ memberCount: "desc" }, { createdAt: "desc" }],
      take: 50,
    });

    const items = groups.map((g) => {
      const anyG = g as typeof g & { members?: Array<{ role: string; status: string }> };
      return {
        ...g,
        myMembership: anyG.members?.[0] ?? null,
      };
    });

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/", requireAuth, requireVerified, async (req, res, next) => {
  try {
    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400, details: parsed.error.flatten() } });
    }
    const userId = req.user!.id;
    const membershipCount = await prisma.groupMember.count({ where: { userId, status: "ACTIVE" } });
    if (membershipCount >= 100) {
      return res.status(400).json({ error: { message: "Maximum 100 groups per user", status: 400 } });
    }

    const baseSlug = parsed.data.slug ?? toSlug(parsed.data.name);
    const existingSlug = await prisma.group.findUnique({ where: { slug: baseSlug }, select: { id: true } });
    const slug = existingSlug ? `${baseSlug}-${Math.floor(Math.random() * 10000)}` : baseSlug;

    const group = await prisma.group.create({
      data: {
        name: parsed.data.name,
        slug,
        description: parsed.data.description ?? null,
        rules: parsed.data.rules ?? null,
        ownerId: userId,
        privacy: parsed.data.privacy,
        membershipRule: parsed.data.privacy === "PRIVATE" ? "APPROVAL_REQUIRED" : "OPEN_TO_ALL",
        memberCount: 1,
        members: {
          create: { userId, role: "ADMIN", status: "ACTIVE" },
        },
      },
    });

    return res.status(201).json(group);
  } catch (err) {
    return next(err);
  }
});

groupsRouter.get("/:slug", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const group = await prisma.group.findUnique({
      where: { slug: String(req.params.slug) },
      include: {
        owner: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        ...(viewerId
          ? { members: { where: { userId: viewerId }, select: { role: true, status: true } } }
          : {}),
      },
    });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }

    const anyG = group as typeof group & { members?: Array<{ role: string; status: string }> };
    const myMembership = anyG.members?.[0] ?? null;

    return res.status(200).json({
      ...group,
      myMembership,
    });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.patch("/:slug", requireAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({
      where: { slug: String(req.params.slug) },
      include: { members: { where: { userId: req.user!.id } } },
    });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    const me = group.members[0];
    if (group.ownerId !== req.user!.id && me?.role !== "ADMIN") {
      return res.status(403).json({ error: { message: "Group admin required", status: 403 } });
    }

    const updated = await prisma.group.update({
      where: { id: group.id },
      data: {
        ...(typeof req.body?.description === "string" ? { description: req.body.description } : {}),
        ...(typeof req.body?.rules === "string" ? { rules: req.body.rules } : {}),
      },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/:slug/join", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId } },
    });
    if (existing?.status === "BANNED") {
      return res.status(403).json({ error: { message: "You are banned from this group", status: 403 } });
    }
    if (existing?.status === "ACTIVE") {
      return res.status(200).json({ status: "ACTIVE" });
    }

    const count = await prisma.groupMember.count({ where: { userId, status: "ACTIVE" } });
    if (count >= 100) {
      return res.status(400).json({ error: { message: "Maximum 100 groups per user", status: 400 } });
    }

    const nextStatus = group.privacy === "PRIVATE" ? "PENDING" : "ACTIVE";
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: group.id, userId } },
      update: { status: nextStatus, leftAt: null, role: "MEMBER" },
      create: { groupId: group.id, userId, status: nextStatus, role: "MEMBER" },
    });

    if (nextStatus === "ACTIVE") {
      await prisma.group.update({
        where: { id: group.id },
        data: { memberCount: { increment: 1 } },
      });
    } else {
      await createNotification({
        recipientId: group.ownerId,
        actorId: userId,
        type: "GROUP_JOIN_REQUEST",
        entityType: "group",
        entityId: group.id,
        body: group.name,
      });
    }

    return res.status(200).json({ status: nextStatus });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/:slug/leave", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    if (group.ownerId === userId) {
      return res.status(400).json({
        error: { message: "Group owner must transfer ownership before leaving", status: 400 },
      });
    }

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId } },
    });
    if (existing && existing.status === "ACTIVE") {
      await prisma.$transaction([
        prisma.groupMember.update({
          where: { groupId_userId: { groupId: group.id, userId } },
          data: { status: "LEFT", leftAt: new Date() },
        }),
        prisma.group.update({
          where: { id: group.id },
          data: { memberCount: { decrement: 1 } },
        }),
      ]);
    }
    return res.status(200).json({ left: true });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/:slug/transfer-ownership", requireAuth, async (req, res, next) => {
  try {
    const newOwnerUsername = String(req.body?.username ?? "");
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    if (group.ownerId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Only group owner can transfer ownership", status: 403 } });
    }
    const target = await prisma.user.findUnique({ where: { username: newOwnerUsername }, select: { id: true } });
    if (!target) return res.status(404).json({ error: { message: "Target user not found", status: 404 } });

    const targetMember = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: target.id } },
    });
    if (!targetMember || targetMember.status !== "ACTIVE") {
      return res.status(400).json({ error: { message: "Target user must be an active member", status: 400 } });
    }

    await prisma.$transaction([
      prisma.group.update({ where: { id: group.id }, data: { ownerId: target.id } }),
      prisma.groupMember.update({
        where: { groupId_userId: { groupId: group.id, userId: target.id } },
        data: { role: "ADMIN" },
      }),
    ]);

    await audit({
      userId: req.user!.id,
      action: "group.ownership_transferred",
      metadata: { groupId: group.id, newOwnerId: target.id },
    });

    return res.status(200).json({ transferred: true, newOwnerId: target.id });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.get("/:slug/members", optionalAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    const viewerId = req.user?.id ?? null;
    if (group.privacy === "PRIVATE") {
      const m = viewerId
        ? await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId: viewerId } } })
        : null;
      if (!m || m.status !== "ACTIVE") {
        return res.status(403).json({ error: { message: "Private group members only", status: 403 } });
      }
    }

    const members = await prisma.groupMember.findMany({
      where: { groupId: group.id, status: { in: ["ACTIVE", "PENDING"] } },
      include: {
        user: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
    return res.status(200).json({ items: members });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.patch("/:slug/members/:userId", requireAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    const actor = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: req.user!.id } },
    });
    if (group.ownerId !== req.user!.id && actor?.role !== "ADMIN") {
      return res.status(403).json({ error: { message: "Group admin required", status: 403 } });
    }

    const targetUserId = String(req.params.userId);
    if (targetUserId === group.ownerId) {
      return res.status(400).json({ error: { message: "Cannot modify group owner", status: 400 } });
    }

    const action = req.body?.action as string;
    const targetMember = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
    });
    if (!targetMember) {
      return res.status(404).json({ error: { message: "Member not found", status: 404 } });
    }

    if (action === "approve" && targetMember.status === "PENDING") {
      await prisma.$transaction([
        prisma.groupMember.update({
          where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
          data: { status: "ACTIVE" },
        }),
        prisma.group.update({ where: { id: group.id }, data: { memberCount: { increment: 1 } } }),
      ]);
      await createNotification({
        recipientId: targetUserId,
        actorId: req.user!.id,
        type: "GROUP_APPROVED",
        entityType: "group",
        entityId: group.id,
        body: group.name,
      });
    } else if (action === "decline" && targetMember.status === "PENDING") {
      await prisma.groupMember.delete({
        where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
      });
    } else if (action === "promote") {
      await prisma.groupMember.update({
        where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
        data: { role: req.body?.role === "MODERATOR" ? "MODERATOR" : "ADMIN" },
      });
    } else if (action === "demote") {
      await prisma.groupMember.update({
        where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
        data: { role: "MEMBER" },
      });
    } else if (action === "remove" || action === "ban") {
      const wasActive = targetMember.status === "ACTIVE";
      await prisma.$transaction([
        prisma.groupMember.update({
          where: { groupId_userId: { groupId: group.id, userId: targetUserId } },
          data: { status: action === "ban" ? "BANNED" : "LEFT", leftAt: new Date() },
        }),
        ...(wasActive
          ? [prisma.group.update({ where: { id: group.id }, data: { memberCount: { decrement: 1 } } })]
          : []),
      ]);
      await audit({
        userId: req.user!.id,
        action: `group.member_${action}`,
        metadata: { groupId: group.id, targetUserId },
      });
    } else {
      return res.status(400).json({ error: { message: "Invalid member action", status: 400 } });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.get("/:slug/posts", optionalAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    const viewerId = req.user?.id ?? null;
    if (group.privacy === "PRIVATE") {
      const m = viewerId
        ? await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId: viewerId } } })
        : null;
      if (!m || m.status !== "ACTIVE") {
        return res.status(403).json({ error: { message: "Private group members only", status: 403 } });
      }
    }

    const posts = await prisma.post.findMany({
      where: { groupId: group.id, deletedAt: null, isHidden: false },
      include: {
        author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        media: { orderBy: { order: "asc" } },
        _count: { select: { likes: true, comments: true } },
        ...(viewerId ? { likes: { where: { userId: viewerId }, select: { id: true } } } : {}),
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 40,
    });

    const items = posts.map((p) => {
      const anyP = p as typeof p & { likes?: unknown[] };
      return {
        ...p,
        likeCount: p._count.likes,
        commentCount: p._count.comments,
        likedByMe: Array.isArray(anyP.likes) ? anyP.likes.length > 0 : false,
      };
    });

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/:slug/posts", requireAuth, requireVerified, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) {
      return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    }
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: req.user!.id } },
    });
    if (!member || member.status !== "ACTIVE") {
      return res.status(403).json({ error: { message: "Must join group to post", status: 403 } });
    }
    const text = String(req.body?.text ?? "").trim();
    if (!text || text.length > 5000) {
      return res.status(400).json({ error: { message: "Post text must be 1-5000 chars", status: 400 } });
    }

    const post = await prisma.post.create({
      data: {
        authorId: req.user!.id,
        groupId: group.id,
        text,
        visibility: group.privacy === "PRIVATE" ? "PRIVATE" : "PUBLIC",
      },
      include: {
        author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
      },
    });
    return res.status(201).json({ ...post, likeCount: 0, commentCount: 0, likedByMe: false });
  } catch (err) {
    return next(err);
  }
});

groupsRouter.post("/:slug/posts/:postId/pin", requireAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: req.user!.id } },
    });
    if (group.ownerId !== req.user!.id && member?.role !== "ADMIN" && member?.role !== "MODERATOR") {
      return res.status(403).json({ error: { message: "Group moderator or admin required", status: 403 } });
    }
    const post = await prisma.post.findUnique({ where: { id: String(req.params.postId) } });
    if (!post || post.groupId !== group.id) return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    const updated = await prisma.post.update({
      where: { id: post.id },
      data: { isPinned: !post.isPinned },
      select: { id: true, isPinned: true },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

groupsRouter.delete("/:slug/posts/:postId", requireAuth, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({ where: { slug: String(req.params.slug) } });
    if (!group || group.deletedAt) return res.status(404).json({ error: { message: "Group not found", status: 404 } });
    const post = await prisma.post.findUnique({ where: { id: String(req.params.postId) } });
    if (!post || post.groupId !== group.id || post.deletedAt) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: req.user!.id } },
    });
    const isMod = group.ownerId === req.user!.id || member?.role === "ADMIN" || member?.role === "MODERATOR";
    if (post.authorId !== req.user!.id && !isMod) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.post.update({ where: { id: post.id }, data: { deletedAt: new Date() } });
    if (isMod && post.authorId !== req.user!.id) {
      await audit({
        userId: req.user!.id,
        action: "group.post_removed",
        metadata: { groupId: group.id, postId: post.id },
      });
    }
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});
