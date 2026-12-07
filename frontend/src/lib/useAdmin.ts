import { useCallback, useState } from "react";
import { type AuditLogEntry, fetchAuditLogs, hideAdminPost, reinstateUser, suspendUser, unhideAdminPost } from "./admin.ts";

export function useAdmin() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAuditLogs = useCallback(async (limit: number, token: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetchAuditLogs(limit, token);
      setLogs(res.logs ?? res.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs");
    } finally {
      setBusy(false);
    }
  }, []);

  const moderateUser = useCallback(async (action: "suspend" | "reinstate", userId: string, reason: string, token: string, duration = 1) => {
    setBusy(true);
    setError(null);
    try {
      if (action === "suspend") await suspendUser(userId, duration, reason, token);
      else await reinstateUser(userId, reason, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation action failed");
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const moderatePost = useCallback(async (action: "hide" | "unhide", postId: string, token: string) => {
    setBusy(true);
    setError(null);
    try {
      return action === "hide" ? await hideAdminPost(postId, token) : await unhideAdminPost(postId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Post visibility update failed");
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  return { logs, busy, error, loadAuditLogs, moderateUser, moderatePost };
}
