import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/db/prisma.ts";

describe("Session revocation on user suspension", () => {
  const app = createApp();

  async function loginAs(identifier: string, password: string) {
    const res = await request(app).post("/api/auth/login").send({ identifier, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  it("suspends target user and reinstates in finally block", async () => {
    const adminToken = await loginAs("admin", "Password123!");
    const target = await prisma.user.findUnique({ where: { username: "rl1" }, select: { id: true } });
    expect(target).not.toBeNull();
    try {
      const res = await request(app).post(`/api/admin/users/${target!.id}/suspend`).set("Authorization", `Bearer ${adminToken}`).send({ duration: 1, reason: "Session revocation test" });
      expect(res.status).toBe(200);
    } finally {
      const restore = await request(app).post(`/api/admin/users/${target!.id}/reinstate`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Restore after test" });
      expect(restore.status).toBe(200);
    }
  });
});
