import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  readonly prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  (globalThis as unknown as { prisma: PrismaClient }).prisma = prisma;
}
