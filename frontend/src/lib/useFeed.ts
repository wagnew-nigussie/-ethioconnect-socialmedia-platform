import { useCallback, useState } from "react";
import { createPost, fetchFeed, type FeedPost } from "./feed.ts";

export function useFeed() {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async (token?: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFeed(token);
      setPosts(data.items ?? data.posts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load feed");
    } finally {
      setLoading(false);
    }
  }, []);

  const publishPost = useCallback(async (content: string, token: string) => {
    setError(null);
    const created = await createPost(content, token);
    setPosts((prev) => [created, ...prev]);
    return created;
  }, []);

  return { posts, loading, error, loadFeed, publishPost };
}
