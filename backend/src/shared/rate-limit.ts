import rateLimit from "express-rate-limit";
import type { Request } from "express";

function shouldSkipTest(req: Request): boolean {
  return process.env.NODE_ENV === "test" && req.headers["x-test-rate-limit"] !== "1";
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipTest,
  message: { error: { message: "Too many requests. Try again later.", status: 429 } },
});

export const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipTest,
  message: { error: { message: "Too many password requests. Try again later.", status: 429 } },
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipTest,
  message: { error: { message: "Too many registration attempts. Try again later.", status: 429 } },
});

export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipTest,
  message: { error: { message: "Upload limit reached. Try again later.", status: 429 } },
});

export const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipTest,
  message: { error: { message: "Rate limit exceeded. Slow down.", status: 429 } },
});
