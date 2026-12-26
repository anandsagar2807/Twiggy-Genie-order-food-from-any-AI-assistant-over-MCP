import { PrismaClient } from "@twiggy-genie/db";

// Single shared Prisma client instance across the whole API process
// (REST routes + MCP tools both import this — one connection pool, one source of truth).
declare global {
  // eslint-disable-next-line no-var
  var __prisma__: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__prisma__ ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prisma__ = prisma;
}
