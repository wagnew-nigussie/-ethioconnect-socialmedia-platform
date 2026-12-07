import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/db/prisma.ts";

describe("Admin post hide and unhide", () => {
  const app = createApp();

  async function loginAs(identifier: string, password: string) {
    const res = await request(app).post("/api/auth/login").send({ identifier, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  it("returns 404 when hiding a non-existent post", async () => {
    const adminToken = await loginAs("admin", "Password123!");
    const res = await request(app).post("/api/admin/posts/nonexistent-post-id/hide").set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it("hides and unhides an existing post while restoring original state", async () => {
    const adminToken = await loginAs("admin", "Password123!");
    const post = await prisma.post.findFirst({ select: { id: true, isHidden: true } });
    expect(post).not.toBeNull();
    try {
      const hideRes = await request(app).post(`/api/admin/posts/${post!.id}/hide`).set("Authorization", `Bearer ${adminToken}`);
      expect(hideRes.status).toBe(200);
      expect(hideRes.body.isHidden).toBe(true);
    } finally {
      if (!post!.isHidden) {
        const unhideRes = await request(app).post(`/api/admin/posts/${post!.id}/unhide`).set("Authorization", `Bearer ${adminToken}`);
        expect(unhideRes.status).toBe(200);
        expect(unhideRes.body.isHidden).toBe(false);
      }
    }
  });
});
