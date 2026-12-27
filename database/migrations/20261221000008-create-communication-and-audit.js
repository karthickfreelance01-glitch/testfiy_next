"use strict";

/** Notifications, email templates/logs, audit log and contact messages. */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };

    await queryInterface.createTable("notifications", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      type: { type: Sequelize.STRING(40), allowNull: false },
      title: { type: Sequelize.STRING(160), allowNull: false },
      message: { type: Sequelize.TEXT, allowNull: false },
      icon: { type: Sequelize.STRING(40), allowNull: true },
      tone: { type: Sequelize.STRING(20), allowNull: true },
      link: { type: Sequelize.STRING(255), allowNull: true },
      read_at: { type: Sequelize.DATE, allowNull: true },
      ...ts,
    });
    await queryInterface.addIndex("notifications", ["user_id", "read_at"]);

    await queryInterface.createTable("email_templates", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(120), allowNull: false },
      subject: { type: Sequelize.STRING(255), allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: false },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });

    await queryInterface.createTable("email_logs", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      recipient: { type: Sequelize.STRING(190), allowNull: false },
      template_key: { type: Sequelize.STRING(60), allowNull: true },
      template_name: { type: Sequelize.STRING(120), allowNull: true },
      subject: { type: Sequelize.STRING(255), allowNull: false },
      status: {
        type: Sequelize.ENUM("queued", "sent", "delivered", "opened", "bounced", "failed", "skipped"),
        allowNull: false,
        defaultValue: "queued",
      },
      error: { type: Sequelize.TEXT, allowNull: true },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      ...ts,
    });
    await queryInterface.addIndex("email_logs", ["created_at"]);

    await queryInterface.createTable("audit_logs", {
      id: { type: Sequelize.BIGINT, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "users", key: "id" },
        onDelete: "SET NULL",
      },
      actor_name: { type: Sequelize.STRING(150), allowNull: true },
      action: { type: Sequelize.STRING(60), allowNull: false },
      entity_type: { type: Sequelize.STRING(40), allowNull: true },
      entity_id: { type: Sequelize.INTEGER, allowNull: true },
      level: { type: Sequelize.STRING(10), allowNull: false, defaultValue: "info" },
      message: { type: Sequelize.TEXT, allowNull: false },
      meta: { type: Sequelize.JSONB, allowNull: true },
      ip_address: { type: Sequelize.STRING(45), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    });
    await queryInterface.addIndex("audit_logs", ["entity_type", "entity_id"]);
    await queryInterface.addIndex("audit_logs", ["created_at"]);

    await queryInterface.createTable("contact_messages", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(150), allowNull: false },
      mobile: { type: Sequelize.STRING(15), allowNull: false },
      email: { type: Sequelize.STRING(190), allowNull: true },
      message: { type: Sequelize.TEXT, allowNull: false },
      status: {
        type: Sequelize.ENUM("new", "read", "closed"),
        allowNull: false,
        defaultValue: "new",
      },
      ...ts,
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("contact_messages");
    await queryInterface.dropTable("audit_logs");
    await queryInterface.dropTable("email_logs");
    await queryInterface.dropTable("email_templates");
    await queryInterface.dropTable("notifications");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_email_logs_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_contact_messages_status";');
  },
};
