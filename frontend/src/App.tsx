import { createComment, likePost, unlikePost, type FeedPost } from "./lib/feed";
import { type FormEvent, useEffect, useState } from "react";
import { useAdmin, useAuth, useFeed } from "./lib/index.ts";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export default function App() {
  const { token, user, loading: authLoading, login, refresh, logout } = useAuth();
  const { posts, loading: feedLoading, error: feedError, loadFeed, publishPost } = useFeed();
  const { logs, busy: adminBusy, error: adminError, loadAuditLogs, moderateUser, moderatePost } = useAdmin();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [content, setContent] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [modReason, setModReason] = useState("");
  const [modDuration, setModDuration] = useState("1");
  const [targetPostId, setTargetPostId] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [backendOk, setBackendOk] = useState<boolean | null>(null);

  const isAdmin = user?.role === "PLATFORM_ADMIN";

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => r.ok)
      .then((ok) => setBackendOk(ok))
      .catch(() => setBackendOk(false));
  }, []);

  useEffect(() => {
    void loadFeed(token);
  }, [loadFeed, token]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await login(identifier.trim(), password);
      setPassword("");
      setStatusMsg("Signed in successfully.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Sign-in failed.");
    }
  }

  async function handleToggleLike(post: FeedPost) {
    if (!token) return;
    setStatusMsg(null);
    try {
      if (post.likedByMe) { await unlikePost(post.id, token); } else { await likePost(post.id, token); }
      await loadFeed(token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to update like.");
    }
  }

  async function handleAddComment(postId: string) {
    const text = (commentDrafts[postId] ?? "").trim();
    if (!token || !text) return;
    setStatusMsg(null);
    try {
      await createComment(postId, text, token);
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      await loadFeed(token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to post comment.");
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (!token || !content.trim()) return;
    setStatusMsg(null);
    try {
      await publishPost(content.trim(), token);
      setContent("");
      setStatusMsg("Post published.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to publish post.");
    }
  }

  async function handleUserAction(action: "suspend" | "reinstate") {
    if (!token || !targetUserId.trim() || !modReason.trim()) return;
    setStatusMsg(null);
    try {
      await moderateUser(action, targetUserId.trim(), modReason.trim(), token, Number(modDuration) || 1);
      setStatusMsg(`User ${action} completed.`);
      await loadAuditLogs(20, token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "User moderation failed.");
    }
  }

  async function handlePostAction(action: "hide" | "unhide") {
    if (!token || !targetPostId.trim()) return;
    setStatusMsg(null);
    try {
      await moderatePost(action, targetPostId.trim(), token);
      setStatusMsg(`Post ${action} completed.`);
      await loadFeed(token);
      await loadAuditLogs(20, token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Post moderation failed.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between rounded-xl bg-white p-5 shadow-sm">
          <div>
            <h1 className="text-xl font-bold">EthioConnect</h1>
            <p className="text-xs text-slate-500">Backend: {backendOk === null ? "checking..." : backendOk ? "ok" : "unreachable"}</p>
          </div>
          {user ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void refresh().then(() => setStatusMsg("Session refreshed.")).catch((err) => setStatusMsg(err instanceof Error ? err.message : "Refresh failed."))} className="rounded-lg border px-3 py-1.5 text-xs font-medium">
                Refresh token
              </button>
              <button type="button" onClick={() => void logout()} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white">
                Sign out ({user.username})
              </button>
              <button type="button" onClick={() => void logout(true)} className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white">
                Sign out all
              </button>
            </div>
          ) : null}
        </header>

        {!token ? (
          <form onSubmit={handleLogin} className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Sign in</h2>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Username or email" className="w-full rounded-lg border px-3 py-2 text-sm" required />
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-lg border px-3 py-2 text-sm" required />
            <button type="submit" disabled={authLoading} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {authLoading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePublish} className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Create post</h2>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={3} placeholder="Share an update with EthioConnect..." className="w-full rounded-lg border px-3 py-2 text-sm" required />
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Publish</button>
          </form>
        )}

        {token && isAdmin ? (
          <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Admin Moderation & Audit Logs</h2>
              <button type="button" disabled={adminBusy} onClick={() => void loadAuditLogs(20, token)} className="rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50">
                {adminBusy ? "Working..." : "Load Audit Logs"}
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} placeholder="Target user ID" className="rounded-lg border px-3 py-1.5 text-sm" />
              <input value={modReason} onChange={(e) => setModReason(e.target.value)} placeholder="Reason" className="rounded-lg border px-3 py-1.5 text-sm" />
              <input type="number" min={1} value={modDuration} onChange={(e) => setModDuration(e.target.value)} placeholder="Days" className="rounded-lg border px-3 py-1.5 text-sm" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={adminBusy} onClick={() => void handleUserAction("suspend")} className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">Suspend User</button>
              <button type="button" disabled={adminBusy} onClick={() => void handleUserAction("reinstate")} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">Reinstate User</button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input value={targetPostId} onChange={(e) => setTargetPostId(e.target.value)} placeholder="Target post ID" className="flex-1 rounded-lg border px-3 py-1.5 text-sm" />
              <button type="button" disabled={adminBusy} onClick={() => void handlePostAction("hide")} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">Hide Post</button>
              <button type="button" disabled={adminBusy} onClick={() => void handlePostAction("unhide")} className="rounded-lg bg-slate-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">Unhide Post</button>
            </div>
            {adminError && <p className="text-sm text-red-600">{adminError}</p>}
            {logs.length > 0 && (
              <ul className="space-y-2 border-t pt-3 text-xs">
                {logs.map((entry) => (
                  <li key={entry.id} className="rounded border border-slate-200 p-2">
                    <span className="font-semibold">{entry.action}</span> — target: {entry.targetId ?? "n/a"} ({entry.createdAt})
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {statusMsg && <p className="text-sm text-slate-700">{statusMsg}</p>}
        {feedError && <p className="text-sm text-red-600">{feedError}</p>}

        <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Feed</h2>
          {feedLoading ? (
            <p className="text-sm text-slate-500">Loading feed...</p>
          ) : posts.length === 0 ? (
            <p className="text-sm text-slate-500">No posts available yet.</p>
          ) : (
            <ul className="space-y-3">
              {posts.map((post) => (
                <li key={post.id} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-sm text-slate-800">{post.text ?? post.content}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-500"><button type="button" onClick={() => handleToggleLike(post)} className="rounded border px-2 py-1 text-slate-700 hover:bg-slate-100">{post.likedByMe ? "Unlike" : "Like"} ({post.likeCount ?? 0})</button><span>{post.createdAt}</span></div><div className="mt-2 flex gap-2"><input value={commentDrafts[post.id] ?? ""} onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))} placeholder="Write a comment..." className="flex-1 rounded border px-2 py-1 text-xs" /><button type="button" onClick={() => handleAddComment(post.id)} className="rounded border px-2 py-1 text-xs hover:bg-slate-100">Comment</button></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
