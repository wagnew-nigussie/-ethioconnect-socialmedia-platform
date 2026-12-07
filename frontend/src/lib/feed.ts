import { apiRequest } from "./api.ts";

export interface FeedPost {
  id: string;
  text?: string;
  content?: string;
  createdAt: string;
  authorId?: string;
  isHidden?: boolean;
  likeCount?: number;
  likedByMe?: boolean;
  author?: { id: string; username: string; displayName?: string | null; fullName?: string | null };
}

export interface FeedResponse {
  items?: FeedPost[];
  posts?: FeedPost[];
}

export function fetchFeed(token?: string | null): Promise<FeedResponse> {
  return apiRequest<FeedResponse>("/feed", {
    method: "GET",
    token,
  });
}

export function createPost(content: string, token: string): Promise<FeedPost> {
  return apiRequest<FeedPost>("/posts", {
    method: "POST",
    token,
    body: JSON.stringify({ text: content, visibility: "PUBLIC" }),
  });
}

export function likePost(postId: string, token: string): Promise<{ likeCount?: number; likedByMe?: boolean }> {
  return apiRequest(`/posts/${postId}/like`, { method: "POST", token });
}

export function unlikePost(postId: string, token: string): Promise<{ likeCount?: number; likedByMe?: boolean }> {
  return apiRequest(`/posts/${postId}/like`, { method: "DELETE", token });
}

export function createComment(postId: string, text: string, token: string): Promise<unknown> {
  return apiRequest(`/posts/${postId}/comments`, {
    method: "POST",
    token,
    body: JSON.stringify({ text }),
  });
}
