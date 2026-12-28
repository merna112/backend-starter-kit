import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import { cache } from "../src/lib/cache.js";
import { enqueue, registerHandler } from "../src/lib/queue.js";
import { store } from "../src/lib/store.js";
import { generateTotpSecret, totpCode, verifyTotp } from "../src/lib/totp.js";

describe("totp", () => {
  it("generates and verifies codes", () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(16);
    expect(verifyTotp(secret, totpCode(secret))).toBe(true);
    expect(verifyTotp(secret, "000000")).toBe(totpCode(secret) === "000000");
  });
});
describe("cache", () => {
  it("set/get/invalidate prefix", async () => {
    await cache.set("x:1", { a: 1 }, 60);
    expect(await cache.get("x:1")).toEqual({ a: 1 });
    await cache.invalidatePrefix("x:");
    expect(await cache.get("x:1")).toBeNull();
  });
});
describe("queue", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("uses the in-process queue even when CI provides Redis", () => {
    expect(env.REDIS_URL).toBeFalsy();
  });

  it("marks a job failed after its only attempt", async () => {
    vi.useFakeTimers();
    store.reset();
    const handler = vi.fn(async () => { throw new Error("boom"); });
    registerHandler("always-fails-once", handler);
    const job = await enqueue("always-fails-once", {}, { maxAttempts: 1 });
    expect(job.status).toBe("pending");
    await vi.advanceTimersByTimeAsync(0);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(store.jobs.get(job.id)?.attempts).toBe(1);
    expect(store.jobs.get(job.id)?.status).toBe("failed");
    expect(store.jobs.get(job.id)?.lastError).toBe("boom");
  });

  it("retries with backoff then marks failed", async () => {
    vi.useFakeTimers();
    store.reset();
    const handler = vi.fn(async () => { throw new Error("boom"); });
    registerHandler("always-fails", handler);
    const job = await enqueue("always-fails", {}, { maxAttempts: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(store.jobs.get(job.id)).toMatchObject({ status: "pending", attempts: 1, lastError: "boom" });
    await vi.advanceTimersByTimeAsync(1999);
    expect(handler).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(handler).toHaveBeenCalledTimes(2);
    expect(store.jobs.get(job.id)).toMatchObject({ status: "failed", attempts: 2, lastError: "boom" });
    await vi.advanceTimersByTimeAsync(4000);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("clears the last error when a retry succeeds", async () => {
    vi.useFakeTimers();
    store.reset();
    const handler = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("temporary"))
      .mockResolvedValueOnce(undefined);
    registerHandler("fails-once", handler);
    const job = await enqueue("fails-once", {}, { maxAttempts: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.jobs.get(job.id)).toMatchObject({ status: "pending", attempts: 1, lastError: "temporary" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(handler).toHaveBeenCalledTimes(2);
    expect(store.jobs.get(job.id)).toMatchObject({ status: "completed", attempts: 2, lastError: null });
  });
  it("transaction rolls back on throw", async () => {
    store.reset();
    await expect(store.transaction(async () => {
      store.auditLogs.push({ id: "1", actorId: null, action: "x", resource: "y", meta: {}, createdAt: new Date() });
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
    expect(store.auditLogs).toHaveLength(0);
  });
});

import { emailEnabled, passwordResetEmail, sendEmail, verificationEmail } from "../src/lib/email.js";
import { usePrisma } from "../src/lib/prisma.js";
import { s3Enabled, storage } from "../src/lib/storage.js";

describe("email/storage/persistence fallbacks (no external services in tests)", () => {
  it("email uses dev log transport without SMTP_HOST and builds links", async () => {
    expect(emailEnabled).toBe(false);
    expect(verificationEmail("a@test.dev", "tok").text).toContain("/verify-email?token=tok");
    expect(passwordResetEmail("a@test.dev", "tok").text).toContain("/reset-password?token=tok");
    await expect(sendEmail({ to: "a@test.dev", subject: "Hi", text: "hello" }))
      .resolves.toEqual({ delivered: false, provider: "dev-log" });
  });
  it("storage round-trips in memory without S3_BUCKET", async () => {
    expect(s3Enabled).toBe(false);
    await storage.put("uploads/test/hello.txt", Buffer.from("hello"), "text/plain");
    expect((await storage.get("uploads/test/hello.txt"))?.toString()).toBe("hello");
    await storage.delete("uploads/test/hello.txt");
    expect(await storage.get("uploads/test/hello.txt")).toBeNull();
  });
  it("prisma persistence is off without DATABASE_URL in tests", () => {
    expect(usePrisma).toBe(false);
  });
});
