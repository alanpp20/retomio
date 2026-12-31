import { PrismaClient } from "@prisma/client";
const globalDb = globalThis as unknown as { prisma?: PrismaClient };
// Netlify injects its branch-specific PostgreSQL URL into Functions.
const datasourceUrl = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
export const db =
  globalDb.prisma ??
  (datasourceUrl ? new PrismaClient({ datasourceUrl }) : new PrismaClient());
if (process.env.NODE_ENV !== "production") globalDb.prisma = db;
