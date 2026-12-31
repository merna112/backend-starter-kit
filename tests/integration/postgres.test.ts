import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { disconnectPrisma, getPrisma, usePrisma } from "../../src/lib/prisma.js";

/**
 * Real-PostgreSQL integration tests. Skipped unless DATABASE_URL is set
 * AND PRISMA_IN_TESTS=1 (CI runs them after `prisma migrate deploy`).
 * Locally: docker compose up -d postgres, then
 *   DATABASE_URL=postgresql://starter:starter@localhost:5432/starter \
 *   PRISMA_IN_TESTS=1 npx prisma migrate deploy
 *   DATABASE_URL=... PRISMA_IN_TESTS=1 npm run test:integration
 */
const enabled = usePrisma && process.env.PRISMA_IN_TESTS === "1";
const email = `integration-${Date.now()}@test.dev`;

describe.skipIf(!enabled)("PostgreSQL persistence (Prisma)", () => {
  const app = createApp();

  afterAll(async () => {
    const db = await getPrisma();
    await db.user.deleteMany({ where: { email } });
    await disconnectPrisma();
  });

  it("register + login persist the user and session in PostgreSQL", async () => {
    const register = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, name: "Integration", password: "password123" });
    expect(register.status).toBe(201);

    const db = await getPrisma();
    const user = await db.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    expect(user.name).toBe("Integration");

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "password123" });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeTruthy();

    const sessions = await db.session.findMany({ where: { userId: user.id } });
    expect(sessions.length).toBeGreaterThan(0);
  });

  it("RBAC seed exists (roles + permissions)", async () => {
    const db = await getPrisma();
    expect(await db.role.findUnique({ where: { name: "admin" } })).not.toBeNull();
    expect(await db.permission.count()).toBeGreaterThan(0);
  });
});
