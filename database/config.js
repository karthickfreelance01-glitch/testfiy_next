// Sequelize CLI connection config. Reads DATABASE_URL from .env so the CLI
// and the Next.js app always talk to the same PostgreSQL database.
require("dotenv").config();

const base = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  logging: process.env.DB_LOGGING === "true" ? console.log : false,
  migrationStorageTableName: "sequelize_meta",
  seederStorage: "sequelize",
  seederStorageTableName: "sequelize_data",
  dialectOptions:
    process.env.DB_SSL === "true" ? { ssl: { require: true, rejectUnauthorized: false } } : {},
};

module.exports = { development: base, test: base, production: base };
