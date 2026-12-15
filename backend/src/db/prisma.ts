import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";

// One instance per process. Existing SQL routes share Prisma's connection pool.
export function createDatabase(connectionString: string) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  async function check() {
    await prisma.$queryRaw`SELECT 1 AS ok`;
  }
  async function close() {
    try {
      await prisma.$disconnect();
    } finally {
      await pool.end();
    }
  }
  return { pool, prisma, check, close };
}
