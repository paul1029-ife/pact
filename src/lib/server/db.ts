import { PrismaClient } from "@prisma/client";
import { ApiError } from "./http";

const globalDatabase = globalThis as unknown as { pactPrisma?: PrismaClient };
export function database(): PrismaClient {
  if (!process.env.DATABASE_URL)
    throw new ApiError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "Metadata storage is not configured. Add DATABASE_URL and run the database migrations.",
    );
  globalDatabase.pactPrisma ??= new PrismaClient();
  return globalDatabase.pactPrisma;
}
