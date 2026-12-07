import type { Request, Response, NextFunction } from "express";
import {
  createDataExport,
  deactivateAccount,
  getDataExport,
  getMe,
  listActiveSessions,
  listDataExports,
  requestAccountDeletion,
  revokeSessionById,
} from "./account.service.ts";
import { prisma } from "../../db/prisma.ts";

export async function getMeController(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getMe(req.user!.id);
    if (!data) return res.status(404).json({ error: { message: "User not found", status: 404 } });
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function listSessionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listActiveSessions(req.user!.id);
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function revokeSessionController(req: Request, res: Response, next: NextFunction) {
  try {
    const ok = await revokeSessionById(req.user!.id, String(req.params.id ?? ""));
    if (!ok) return res.status(404).json({ error: { message: "Session not found", status: 404 } });
    return res.status(200).json({ revoked: true });
  } catch (err) {
    return next(err);
  }
}

export async function deactivateController(req: Request, res: Response, next: NextFunction) {
  try {
    await deactivateAccount(req.user!.id, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    res.clearCookie("refresh_token", { path: "/api/auth" });
    return res.status(200).json({ message: "Account deactivated. Log in anytime to restore it." });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAccountController(req: Request, res: Response, next: NextFunction) {
  try {
    await requestAccountDeletion(req.user!.id, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    res.clearCookie("refresh_token", { path: "/api/auth" });
    return res.status(200).json({
      message: "Account scheduled for permanent deletion in 30 days. Log in before then to cancel.",
    });
  } catch (err) {
    return next(err);
  }
}

export async function createExportController(req: Request, res: Response, next: NextFunction) {
  try {
    const record = await createDataExport(req.user!.id);
    return res.status(201).json(record);
  } catch (err) {
    return next(err);
  }
}

export async function listExportsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listDataExports(req.user!.id);
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function downloadExportController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await getDataExport(req.user!.id, String(req.params.id ?? ""));
    if (!result.ok) {
      const status = result.reason === "expired" ? 410 : 404;
      return res.status(status).json({ error: { message: `Export ${result.reason}`, status } });
    }
    res.setHeader("Content-Disposition", `attachment; filename="ethioconnect-export-${req.user!.id}.json"`);
    return res.status(200).json(result.data);
  } catch (err) {
    return next(err);
  }
}

export async function acceptPoliciesController(req: Request, res: Response, next: NextFunction) {
  try {
    const version = String(req.body?.version ?? "1.0");
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { termsVersion: version, termsAcceptedAt: new Date() },
    });
    return res.status(200).json({ accepted: true, version });
  } catch (err) {
    return next(err);
  }
}
