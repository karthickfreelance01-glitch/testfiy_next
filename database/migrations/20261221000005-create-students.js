"use strict";

/** Student profiles: one-to-one with users, belong to a plan and a batch. */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("students", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      reg_no: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      dob: { type: Sequelize.DATEONLY, allowNull: true },
      gender: { type: Sequelize.ENUM("Male", "Female", "Transgender"), allowNull: true },
      category: {
        type: Sequelize.ENUM("General", "OBC-NCL", "SC", "ST", "EWS"),
        allowNull: true,
      },
      nationality: { type: Sequelize.STRING(60), allowNull: false, defaultValue: "Indian" },
      father_name: { type: Sequelize.STRING(150), allowNull: true },
      mother_name: { type: Sequelize.STRING(150), allowNull: true },
      mobile: { type: Sequelize.STRING(15), allowNull: true },
      state: { type: Sequelize.STRING(60), allowNull: true },
      city: { type: Sequelize.STRING(80), allowNull: true },
      address: { type: Sequelize.TEXT, allowNull: true },
      photo_path: { type: Sequelize.STRING(255), allowNull: true },
      plan_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "plans", key: "id" },
        onDelete: "SET NULL",
      },
      preferred_session_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "exam_sessions", key: "id" },
        onDelete: "SET NULL",
      },
      batch_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "batches", key: "id" },
        onDelete: "SET NULL",
      },
      batch_assigned_at: { type: Sequelize.DATE, allowNull: true },
      payment_status: {
        type: Sequelize.ENUM("pending", "paid", "failed", "refunded"),
        allowNull: false,
        defaultValue: "pending",
      },
      registration_status: {
        type: Sequelize.ENUM("submitted", "approved", "rejected"),
        allowNull: false,
        defaultValue: "submitted",
      },
      approved_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex("students", ["batch_id"]);
    await queryInterface.addIndex("students", ["payment_status"]);
    await queryInterface.addIndex("students", ["category"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("students");
    for (const t of [
      "enum_students_gender",
      "enum_students_category",
      "enum_students_payment_status",
      "enum_students_registration_status",
    ]) {
      await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${t}";`);
    }
  },
};
