"use strict";

/**
 * Sequences for human-readable numbers:
 *  - registration numbers  NMX26-00142  (student_reg_no_seq)
 *  - invoice numbers       INV-2026-0142 (invoice_no_seq)
 * The seeder moves each sequence past the highest seeded value.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query("CREATE SEQUENCE IF NOT EXISTS student_reg_no_seq START 1;");
    await queryInterface.sequelize.query("CREATE SEQUENCE IF NOT EXISTS invoice_no_seq START 1;");
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query("DROP SEQUENCE IF EXISTS invoice_no_seq;");
    await queryInterface.sequelize.query("DROP SEQUENCE IF EXISTS student_reg_no_seq;");
  },
};
