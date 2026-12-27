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
import type { Batch, ExamSession } from "./exam";
import type { User } from "./user";

export const GENDERS = ["Male", "Female", "Transgender"] as const;
export const CATEGORIES = ["General", "OBC-NCL", "SC", "ST", "EWS"] as const;
export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;
export const REGISTRATION_STATUSES = ["submitted", "approved", "rejected"] as const;

export type Gender = (typeof GENDERS)[number];
export type Category = (typeof CATEGORIES)[number];
export type StudentPaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export class Student extends Model<InferAttributes<Student>, InferCreationAttributes<Student>> {
  declare id: CreationOptional<number>;
  declare userId: ForeignKey<User["id"]>;
  declare regNo: string;
  declare dob: string | null;
  declare gender: Gender | null;
  declare category: Category | null;
  declare nationality: CreationOptional<string>;
  declare fatherName: string | null;
  declare motherName: string | null;
  declare mobile: string | null;
  declare state: string | null;
  declare city: string | null;
  declare address: string | null;
  declare photoPath: string | null;
  declare planId: ForeignKey<Plan["id"]> | null;
  declare preferredSessionId: ForeignKey<ExamSession["id"]> | null;
  declare batchId: ForeignKey<Batch["id"]> | null;
  declare batchAssignedAt: Date | null;
  declare paymentStatus: CreationOptional<StudentPaymentStatus>;
  declare registrationStatus: CreationOptional<RegistrationStatus>;
  declare approvedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;

  declare user?: NonAttribute<User>;
  declare plan?: NonAttribute<Plan>;
  declare batch?: NonAttribute<Batch>;
  declare preferredSession?: NonAttribute<ExamSession>;
}

export function initStudentModel(sequelize: Sequelize) {
  Student.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      regNo: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      dob: { type: DataTypes.DATEONLY, allowNull: true },
      gender: { type: DataTypes.ENUM(...GENDERS), allowNull: true },
      category: { type: DataTypes.ENUM(...CATEGORIES), allowNull: true },
      nationality: { type: DataTypes.STRING(60), allowNull: false, defaultValue: "Indian" },
      fatherName: { type: DataTypes.STRING(150), allowNull: true },
      motherName: { type: DataTypes.STRING(150), allowNull: true },
      mobile: { type: DataTypes.STRING(15), allowNull: true },
      state: { type: DataTypes.STRING(60), allowNull: true },
      city: { type: DataTypes.STRING(80), allowNull: true },
      address: { type: DataTypes.TEXT, allowNull: true },
      photoPath: { type: DataTypes.STRING(255), allowNull: true },
      batchAssignedAt: { type: DataTypes.DATE, allowNull: true },
      paymentStatus: {
        type: DataTypes.ENUM(...PAYMENT_STATUSES),
        allowNull: false,
        defaultValue: "pending",
      },
      registrationStatus: {
        type: DataTypes.ENUM(...REGISTRATION_STATUSES),
        allowNull: false,
        defaultValue: "submitted",
      },
      approvedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      deletedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "students", paranoid: true }
  );
}
