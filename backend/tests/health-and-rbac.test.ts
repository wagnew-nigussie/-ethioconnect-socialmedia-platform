import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";

describe("EthioConnect backend smoke, RBAC, and audit logs", () => {
  const app = createApp();
  let adminToken = "";

  beforeAll(async () => {
    adminToken = await loginAs("admin", "Password123!");
  });

  async function loginAs(identifier: string, password: string) {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ identifier, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  it("returns 200 on GET /api/health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated access to GET /api/admin/audit-logs with 401", async () => {
    const res = await request(app).get("/api/admin/audit-logs");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin user rl1 on GET /api/admin/audit-logs with 403", async () => {
    const token = await loginAs("rl1", "Password1");
    const res = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("returns paginated audit logs for PLATFORM_ADMIN and rejects invalid limit", async () => {
    const okRes = await request(app)
      .get("/api/admin/audit-logs?page=1&limit=5&action=user.suspended")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(okRes.status).toBe(200);
    expect(Array.isArray(okRes.body.items)).toBe(true);
    expect(okRes.body.pagination).toMatchObject({ page: 1, limit: 5 });

    const badRes = await request(app)
      .get("/api/admin/audit-logs?limit=0")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(badRes.status).toBe(400);
  });

  it("rejects invalid page parameter on GET /api/admin/audit-logs with 400", async () => {
    const res = await request(app)
      .get("/api/admin/audit-logs?page=0")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });

  it("rejects non-numeric page=abc parameter on GET /api/admin/audit-logs with 400", async () => {
    const res = await request(app)
      .get("/api/admin/audit-logs?page=abc")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });

  it("rejects non-numeric limit=abc parameter on GET /api/admin/audit-logs with 400", async () => {
    const res = await request(app)
      .get("/api/admin/audit-logs?limit=abc")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });

  it("rejects negative page=-1 parameter on GET /api/admin/audit-logs with 400", async () => {
    const res = await request(app)
      .get("/api/admin/audit-logs?page=-1")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });

  it("rejects negative limit=-1 parameter on GET /api/admin/audit-logs with 400", async () => {
    const res = await request(app)
      .get("/api/admin/audit-logs?limit=-1")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });
});