import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { PERMISSIONS } from "./store.js";

/**
 * Prisma persistence, enabled by setting DATABASE_URL. The client is
 * lazy-loaded so in-memory mode (tests/dev with no DATABASE_URL) never
 * requires a generated Prisma client or a reachable database.
 * Run `npm run db:generate && npm run db:deploy` before enabling it.
 */
// Justified `any`: the generated Prisma client types only exist after
// `prisma generate` at deploy time; repositories are the single boundary.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Prisma = any;
export const usePrisma =
  Boolean(env.DATABASE_URL) && (env.NODE_ENV !== "test" || env.PRISMA_IN_TESTS);

let client: Prisma | null = null;
let seeded: Promise<void> | null = null;

export async function getPrisma(): Promise<Prisma> {
  if (!usePrisma) throw new Error("Prisma is disabled: DATABASE_URL is not set");
  if (!client) {
    // Dynamic import: @prisma/client throws if the client was never generated.
    const mod = await import("@prisma/client").catch((err) => {
      throw new Error(`Failed to load @prisma/client (run npm run db:generate): ${String(err)}`);
    });
    client = new (mod as Prisma).PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
    logger.info("prisma: connected (PostgreSQL persistence enabled)");
  }
  seeded ??= seedRbac(client);
  await seeded;
  return client;
}

const USER_PERMISSIONS = ["users:read", "notifications:read", "files:create", "files:read", "files:delete"];

/** Idempotently ensure built-in permissions/roles exist in PostgreSQL. */
async function seedRbac(db: Prisma): Promise<void> {
  for (const name of PERMISSIONS) {
    await db.permission.upsert({ where: { name }, update: {}, create: { name, description: name } });
  }
  const perms = await db.permission.findMany();
  const byName = new Map(perms.map((p: { name: string; id: string }) => [p.name, p.id]));
  const ensureRole = async (name: string, description: string, permissionNames: readonly string[]) => {
    const role = await db.role.upsert({ where: { name }, update: {}, create: { name, description } });
    for (const pn of permissionNames) {
      const permissionId = byName.get(pn);
      if (permissionId) {
        await db.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {}, create: { roleId: role.id, permissionId },
        });
      }
    }
  };
  await ensureRole("admin", "Full access", PERMISSIONS);
  await ensureRole("user", "Standard user", USER_PERMISSIONS);
}

export async function disconnectPrisma(): Promise<void> {
  if (client) { await client.$disconnect(); client = null; seeded = null; }
}
