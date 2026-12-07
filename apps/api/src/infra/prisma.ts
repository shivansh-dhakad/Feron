import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

let client: PrismaClient | undefined;

/**
 * The client uses `engineType = "client"` (query compiler + pg driver adapter),
 * so no native Prisma engine binary is required at runtime.
 */
export function getPrisma(databaseUrl: string): PrismaClient {
  client ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis: 3_000 }),
    log: [{ level: "warn", emit: "stdout" }, { level: "error", emit: "stdout" }],
  });
  return client;
}

export async function disconnectPrisma(): Promise<void> {
  await client?.$disconnect();
}
