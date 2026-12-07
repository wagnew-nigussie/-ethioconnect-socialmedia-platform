import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";

describe("Feed and content routes", () => {
  const app = createApp();

  it("rejects unauthenticated access to /api/feed with 401 or 403", async () => {
    const res = await request(app).get("/api/feed");
    expect([401, 403]).toContain(res.status);
  });

  it("rejects unauthenticated post creation on /api/posts with 401 or 403", async () => {
    const res = await request(app).post("/api/posts").send({ content: "Unauthenticated test post" });
    expect([401, 403]).toContain(res.status);
  });

  it("rejects empty post body on /api/posts with 400, 401, or 403", async () => {
    const res = await request(app).post("/api/posts").send({});
    expect([400, 401, 403]).toContain(res.status);
  });

  it("rejects unauthenticated lookup of non-existent post id with 401, 403, or 404", async () => {
    const res = await request(app).get("/api/posts/non-existent-id-check");
    expect([401, 403, 404]).toContain(res.status);
  });

  it("rejects invalid limit query on /api/feed with 400, 401, or 403", async () => {
    const res = await request(app).get("/api/feed?limit=invalid");
    expect([400, 401, 403]).toContain(res.status);
  });
});
