"use strict";

/** Key/value settings and fee plans. */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };

    await queryInterface.createTable("settings", {
      key: { type: Sequelize.STRING(60), primaryKey: true },
      value: { type: Sequelize.JSONB, allowNull: false },
      updated_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "users", key: "id" },
        onDelete: "SET NULL",
      },
      ...ts,
    });

    await queryInterface.createTable("plans", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(120), allowNull: false },
      description: { type: Sequelize.STRING(255), allowNull: true },
      price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      exams_included: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      features: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      is_featured: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      valid_until: { type: Sequelize.DATEONLY, allowNull: true },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("plans");
    await queryInterface.dropTable("settings");
  },
};
