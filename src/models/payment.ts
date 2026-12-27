import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type NonAttribute,
  type Sequelize,
} from "sequelize";
import type { Plan } from "./catalog";
import type { Student } from "./student";

export const PAYMENT_RECORD_STATUSES = ["created", "captured", "failed", "refunded"] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export class Payment extends Model<InferAttributes<Payment>, InferCreationAttributes<Payment>> {
  declare id: CreationOptional<number>;
  declare studentId: ForeignKey<Student["id"]>;
  declare planId: ForeignKey<Plan["id"]> | null;
  declare description: string | null;
  declare orderId: string;
  declare paymentId: string | null;
  declare invoiceNo: string | null;
  declare amount: number;
  declare taxableAmount: number;
  declare cgst: number;
  declare sgst: number;
  declare currency: CreationOptional<string>;
  declare method: string | null;
  declare status: CreationOptional<PaymentRecordStatus>;
  declare gateway: CreationOptional<string>;
  declare mode: CreationOptional<string>;
  declare signatureVerified: CreationOptional<boolean>;
  declare failureReason: string | null;
  declare paidAt: Date | null;
  declare refundAmount: number | null;
  declare refundReason: string | null;
  declare refundId: string | null;
  declare refundedAt: Date | null;
  declare refundedBy: number | null;
  declare gatewayPayload: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare student?: NonAttribute<Student>;
  declare plan?: NonAttribute<Plan>;
}

export function initPaymentModel(sequelize: Sequelize) {
  Payment.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      description: { type: DataTypes.STRING(200), allowNull: true },
      orderId: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      paymentId: { type: DataTypes.STRING(60), allowNull: true, unique: true },
      invoiceNo: { type: DataTypes.STRING(30), allowNull: true, unique: true },
      amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      taxableAmount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      cgst: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      sgst: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: "INR" },
      method: { type: DataTypes.STRING(30), allowNull: true },
      status: {
        type: DataTypes.ENUM(...PAYMENT_RECORD_STATUSES),
        allowNull: false,
        defaultValue: "created",
      },
      gateway: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "razorpay" },
      mode: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "simulated" },
      signatureVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      failureReason: { type: DataTypes.TEXT, allowNull: true },
      paidAt: { type: DataTypes.DATE, allowNull: true },
      refundAmount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
      refundReason: { type: DataTypes.STRING(200), allowNull: true },
      refundId: { type: DataTypes.STRING(60), allowNull: true },
      refundedAt: { type: DataTypes.DATE, allowNull: true },
      refundedBy: { type: DataTypes.INTEGER, allowNull: true },
      gatewayPayload: { type: DataTypes.JSONB, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "payments" }
  );
}
