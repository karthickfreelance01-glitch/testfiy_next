"use strict";

/** Users (admins + students share one login table) and account tokens. */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };

    await queryInterface.createTable("users", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(150), allowNull: false },
      email: { type: Sequelize.STRING(190), allowNull: false },
      password_hash: { type: Sequelize.STRING(255), allowNull: false },
      role: {
        type: Sequelize.ENUM("super_admin", "exam_controller", "accounts", "student"),
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM("pending", "active", "inactive", "blocked"),
        allowNull: false,
        defaultValue: "pending",
      },
      avatar_color: { type: Sequelize.STRING(9), allowNull: true },
      token_version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      last_login_at: { type: Sequelize.DATE, allowNull: true },
      activated_at: { type: Sequelize.DATE, allowNull: true },
      ...ts,
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });
    // Emails are unique among accounts that have not been deleted.
    await queryInterface.addIndex("users", ["email"], {
      unique: true,
      name: "users_email_unique_active",
      where: { deleted_at: null },
    });
    await queryInterface.addIndex("users", ["role"]);

    await queryInterface.createTable("account_tokens", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      type: { type: Sequelize.ENUM("activation", "password_reset"), allowNull: false },
      token_hash: { type: Sequelize.STRING(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used_at: { type: Sequelize.DATE, allowNull: true },
      ...ts,
    });
    await queryInterface.addIndex("account_tokens", ["user_id", "type"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("account_tokens");
    await queryInterface.dropTable("users");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_account_tokens_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_users_role";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_users_status";');
  },
};
