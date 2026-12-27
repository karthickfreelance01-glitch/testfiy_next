"use strict";

/** Payments (Razorpay orders / captures / refunds) and GST split. */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("payments", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      student_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "students", key: "id" },
        onDelete: "RESTRICT",
      },
      plan_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "plans", key: "id" },
        onDelete: "SET NULL",
      },
      description: { type: Sequelize.STRING(200), allowNull: true },
      order_id: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      payment_id: { type: Sequelize.STRING(60), allowNull: true, unique: true },
      invoice_no: { type: Sequelize.STRING(30), allowNull: true, unique: true },
      amount: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      taxable_amount: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      cgst: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      sgst: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "INR" },
      method: { type: Sequelize.STRING(30), allowNull: true },
      status: {
        type: Sequelize.ENUM("created", "captured", "failed", "refunded"),
        allowNull: false,
        defaultValue: "created",
      },
      gateway: { type: Sequelize.STRING(20), allowNull: false, defaultValue: "razorpay" },
      mode: { type: Sequelize.STRING(20), allowNull: false, defaultValue: "simulated" },
      signature_verified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      failure_reason: { type: Sequelize.TEXT, allowNull: true },
      paid_at: { type: Sequelize.DATE, allowNull: true },
      refund_amount: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
      refund_reason: { type: Sequelize.STRING(200), allowNull: true },
      refund_id: { type: Sequelize.STRING(60), allowNull: true },
      refunded_at: { type: Sequelize.DATE, allowNull: true },
      refunded_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "users", key: "id" },
        onDelete: "SET NULL",
      },
      gateway_payload: { type: Sequelize.JSONB, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    });
    await queryInterface.addIndex("payments", ["student_id"]);
    await queryInterface.addIndex("payments", ["status"]);
    await queryInterface.addIndex("payments", ["created_at"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("payments");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_payments_status";');
  },
};
