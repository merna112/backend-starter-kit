// Seed RBAC + an admin user. Requires DATABASE_URL + `npx prisma generate`.
// Plain JS so it also runs inside the production Docker image (no tsx).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const PERMISSIONS = [
  "users:create", "users:read", "users:update", "users:delete",
  "roles:create", "roles:read", "roles:update", "roles:delete",
  "notifications:create", "notifications:read",
  "files:create", "files:read", "files:delete", "audit:read",
];
async function main() {
  for (const name of PERMISSIONS) {
    await prisma.permission.upsert({ where: { name }, update: {}, create: { name, description: name } });
  }
  const all = await prisma.permission.findMany();
  const admin = await prisma.role.upsert({ where: { name: "admin" }, update: {}, create: { name: "admin", description: "Full access" } });
  for (const p of all) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: admin.id, permissionId: p.id } },
      update: {}, create: { roleId: admin.id, permissionId: p.id },
    });
  }
  const userRole = await prisma.role.upsert({ where: { name: "user" }, update: {}, create: { name: "user", description: "Standard user" } });
  const userPerms = ["users:read", "notifications:read", "files:create", "files:read", "files:delete"];
  for (const p of all.filter((x) => userPerms.includes(x.name))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: userRole.id, permissionId: p.id } },
      update: {}, create: { roleId: userRole.id, permissionId: p.id },
    });
  }
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "change-me-admin-password";
  const user = await prisma.user.upsert({
    where: { email }, update: {},
    create: { email, name: "Admin", passwordHash: await bcrypt.hash(password, 10), emailVerified: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: admin.id } },
    update: {}, create: { userId: user.id, roleId: admin.id },
  });
  console.log(`Seeded permissions, roles, admin ${email}`);
}
main()
  .catch((err) => { console.error(err); process.exit(1); })
  .finally(() => prisma.$disconnect());
