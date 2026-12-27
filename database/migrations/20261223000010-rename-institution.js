"use strict";

/**
 * Renames the institution in data that is already seeded: settings (institution
 * details, email sender name) and email templates. Email addresses (login IDs
 * and the mail domain) are not touched. A fresh install has nothing to change,
 * because the seeder already uses the new name.
 */
async function rename(sequelize, from, to) {
  await sequelize.transaction(async (transaction) => {
    const run = (sql) => sequelize.query(sql, { replacements: { from, to, like: `%${from}%` }, transaction });
    await run("UPDATE settings SET value = replace(value::text, :from, :to)::jsonb WHERE value::text LIKE :like");
    await run("UPDATE email_templates SET subject = replace(subject, :from, :to), body = replace(body, :from, :to) WHERE subject LIKE :like OR body LIKE :like");
  });
}

module.exports = {
  async up(queryInterface) {
    await rename(queryInterface.sequelize, "Macnus NEET", "Testify NEET");
  },

  async down(queryInterface) {
    await rename(queryInterface.sequelize, "Testify NEET", "Macnus NEET");
  },
};
