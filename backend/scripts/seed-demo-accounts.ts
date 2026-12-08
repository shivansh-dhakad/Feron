import { env } from "../src/config/index.js";
import { getPrisma, disconnectPrisma } from "../src/infra/prisma.js";
import { DEMO_ORGANIZATION_SLUG, DEMO_SEED_ACCOUNTS } from "../src/modules/auth/demo-accounts.js";
import { assertPasswordPolicy, hashPassword } from "../src/modules/auth/password.js";

async function seedDemoAccounts(): Promise<void> {
  if (env.NODE_ENV !== "development") {
    throw new Error("Demo accounts can only be seeded when NODE_ENV=development");
  }
  const demoPassword = env.DEMO_SEED_PASSWORD;
  if (!demoPassword) {
    throw new Error("Set DEMO_SEED_PASSWORD to a unique local password before seeding demo accounts");
  }
  for (const account of DEMO_SEED_ACCOUNTS) assertPasswordPolicy(demoPassword, account.email);

  const prisma = getPrisma(env.DATABASE_URL);
  try {
    const organization = await prisma.organization.upsert({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      create: { name: "MaintIQ Demo Organization", slug: DEMO_ORGANIZATION_SLUG },
      update: { name: "MaintIQ Demo Organization" },
    });
    const passwordHash = await hashPassword(demoPassword);

    for (const account of DEMO_SEED_ACCOUNTS) {
      const user = await prisma.user.upsert({
        where: { email: account.email },
        create: {
          email: account.email,
          fullName: account.fullName,
          passwordHash,
          emailVerifiedAt: new Date(),
        },
        update: {
          fullName: account.fullName,
          passwordHash,
          emailVerifiedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });

      await prisma.organizationMembership.upsert({
        where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
        create: { organizationId: organization.id, userId: user.id, role: account.role },
        update: { role: account.role },
      });

      console.info(`Seeded ${account.role} demo account: ${account.email}`);
    }
  } finally {
    await disconnectPrisma();
  }
}

await seedDemoAccounts();
