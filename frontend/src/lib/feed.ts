import { apiRequest } from "./api.ts";

export interface FeedPost {
  id: string;
  content: string;
  createdAt: string;
  authorId?: string;
  isHidden?: boolean;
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
    body: JSON.stringify({ content }),
  });
}
