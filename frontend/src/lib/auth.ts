import { apiRequest } from "./api.ts";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role?: string;
}

export interface LoginResponse {
  accessToken: string;
  user?: AuthUser;
}

export interface RefreshResponse {
  accessToken: string;
}

export function loginUser(identifier: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

export function refreshSession(): Promise<RefreshResponse> {
  return apiRequest<RefreshResponse>("/auth/refresh", {
    method: "POST",
  });
}

export function logoutSession(token?: string | null): Promise<void> {
  return apiRequest<void>("/auth/logout", {
    method: "POST",
    token,
  });
}

export function logoutAllSessions(token: string): Promise<void> {
  return apiRequest<void>("/auth/logout-all", {
    method: "POST",
    token,
  });
}
