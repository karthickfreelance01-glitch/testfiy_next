import "server-only";
import pg from "pg";
import { Sequelize } from "sequelize";
import { env } from "./env";

// NUMERIC -> number and COUNT(*) (bigint) -> number instead of strings.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

const globalForDb = globalThis as unknown as { __neetSequelize?: Sequelize };

/**
 * One Sequelize instance per server process. In development the module is
 * re-evaluated on every hot reload, so the instance is kept on globalThis to
 * avoid exhausting PostgreSQL connections.
 */
export function getSequelize(): Sequelize {
  if (globalForDb.__neetSequelize) return globalForDb.__neetSequelize;
  const e = env();
  const sequelize = new Sequelize(e.DATABASE_URL, {
    dialect: "postgres",
    dialectModule: pg,
    logging: e.DB_LOGGING === "true" ? console.log : false,
    pool: { max: 10, min: 0, idle: 10_000, acquire: 30_000 },
    dialectOptions: e.DB_SSL === "true" ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    define: { underscored: true, timestamps: true },
  });
  globalForDb.__neetSequelize = sequelize;
  return sequelize;
}
