import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/db/prisma.ts";

describe("Admin user suspend and reinstate", () => {
  const app = createApp();

  async function loginAs(identifier: string, password: string) {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ identifier, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  it("rejects invalid duration or missing reason with 400 and unknown id with 404", async () => {
    const adminToken = await loginAs("admin", "Password123!");
    const target = await prisma.user.findUnique({ where: { username: "rl1" }, select: { id: true } });
    expect(target).not.toBeNull();

    const badBody = await request(app)
      .post(`/api/admin/users/${target!.id}/suspend`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ duration: 99, reason: "" });
    expect(badBody.status).toBe(400);

    const missingUser = await request(app)
      .post("/api/admin/users/nonexistent-user-id/suspend")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ duration: 7, reason: "Policy test" });
    expect(missingUser.status).toBe(404);
  });

  it("suspends and reinstates a user while leaving account active", async () => {
    const adminToken = await loginAs("admin", "Password123!");
    const target = await prisma.user.findUnique({ where: { username: "rl1" }, select: { id: true } });
    expect(target).not.toBeNull();

    try {
      const suspendRes = await request(app)
        .post(`/api/admin/users/${target!.id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ duration: 7, reason: "Automated test suspension" });
      expect(suspendRes.status).toBe(200);
    } finally {
      const reinstateRes = await request(app)
        .post(`/api/admin/users/${target!.id}/reinstate`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Automated test cleanup" });
      expect(reinstateRes.status).toBe(200);
    }
  });
});
