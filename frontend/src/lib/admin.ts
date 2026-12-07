import { apiRequest } from "./api.ts";

export interface AuditLogEntry {
  id: string;
  action: string;
  actorId?: string;
  targetId?: string;
  createdAt: string;
}

export interface AuditLogsResponse {
  logs?: AuditLogEntry[];
  items?: AuditLogEntry[];
}

export function suspendUser(userId: string, duration: number, reason: string, token: string): Promise<void> {
  return apiRequest<void>(`/admin/users/${userId}/suspend`, {
    method: "POST",
    token,
    body: JSON.stringify({ duration, reason }),
  });
}

export function reinstateUser(userId: string, reason: string, token: string): Promise<void> {
  return apiRequest<void>(`/admin/users/${userId}/reinstate`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason }),
  });
}

export function hideAdminPost(postId: string, token: string): Promise<{ isHidden: boolean; alreadyHidden?: boolean }> {
  return apiRequest<{ isHidden: boolean; alreadyHidden?: boolean }>(`/admin/posts/${postId}/hide`, {
    method: "POST",
    token,
  });
}

export function unhideAdminPost(postId: string, token: string): Promise<{ isHidden: boolean; alreadyHidden?: boolean }> {
  return apiRequest<{ isHidden: boolean; alreadyHidden?: boolean }>(`/admin/posts/${postId}/unhide`, {
    method: "POST",
    token,
  });
}

export function fetchAuditLogs(limit: number, token: string): Promise<AuditLogsResponse> {
  return apiRequest<AuditLogsResponse>(`/admin/audit-logs?limit=${limit}`, {
    method: "GET",
    token,
  });
}
