import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { User } from "./user";

/** Notifications, email templates & logs, settings, audit log, contact form. */

export class Notification extends Model<
  InferAttributes<Notification>,
  InferCreationAttributes<Notification>
> {
  declare id: CreationOptional<number>;
  declare userId: ForeignKey<User["id"]>;
  declare type: string;
  declare title: string;
  declare message: string;
  declare icon: string | null;
  declare tone: string | null;
  declare link: string | null;
  declare readAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class EmailTemplate extends Model<
  InferAttributes<EmailTemplate>,
  InferCreationAttributes<EmailTemplate>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare name: string;
  declare subject: string;
  declare body: string;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export const EMAIL_STATUSES = ["queued", "sent", "delivered", "opened", "bounced", "failed", "skipped"] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export class EmailLog extends Model<InferAttributes<EmailLog>, InferCreationAttributes<EmailLog>> {
  declare id: CreationOptional<number>;
  declare recipient: string;
  declare templateKey: string | null;
  declare templateName: string | null;
  declare subject: string;
  declare status: CreationOptional<EmailStatus>;
  declare error: string | null;
  declare sentAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Setting extends Model<InferAttributes<Setting>, InferCreationAttributes<Setting>> {
  declare key: string;
  declare value: Record<string, unknown>;
  declare updatedBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export type AuditLevel = "info" | "success" | "warning" | "danger";

export class AuditLog extends Model<InferAttributes<AuditLog>, InferCreationAttributes<AuditLog>> {
  declare id: CreationOptional<number>;
  declare userId: number | null;
  declare actorName: string | null;
  declare action: string;
  declare entityType: string | null;
  declare entityId: number | null;
  declare level: CreationOptional<AuditLevel>;
  declare message: string;
  declare meta: Record<string, unknown> | null;
  declare ipAddress: string | null;
  declare createdAt: CreationOptional<Date>;
}

export class ContactMessage extends Model<
  InferAttributes<ContactMessage>,
  InferCreationAttributes<ContactMessage>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare mobile: string;
  declare email: string | null;
  declare message: string;
  declare status: CreationOptional<"new" | "read" | "closed">;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initCommunicationModels(sequelize: Sequelize) {
  Notification.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      type: { type: DataTypes.STRING(40), allowNull: false },
      title: { type: DataTypes.STRING(160), allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      icon: { type: DataTypes.STRING(40), allowNull: true },
      tone: { type: DataTypes.STRING(20), allowNull: true },
      link: { type: DataTypes.STRING(255), allowNull: true },
      readAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "notifications" }
  );

  EmailTemplate.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      key: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(120), allowNull: false },
      subject: { type: DataTypes.STRING(255), allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: false },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "email_templates" }
  );

  EmailLog.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      recipient: { type: DataTypes.STRING(190), allowNull: false },
      templateKey: { type: DataTypes.STRING(60), allowNull: true },
      templateName: { type: DataTypes.STRING(120), allowNull: true },
      subject: { type: DataTypes.STRING(255), allowNull: false },
      status: { type: DataTypes.ENUM(...EMAIL_STATUSES), allowNull: false, defaultValue: "queued" },
      error: { type: DataTypes.TEXT, allowNull: true },
      sentAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "email_logs" }
  );

  Setting.init(
    {
      key: { type: DataTypes.STRING(60), primaryKey: true },
      value: { type: DataTypes.JSONB, allowNull: false },
      updatedBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "settings" }
  );

  AuditLog.init(
    {
      id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER, allowNull: true },
      actorName: { type: DataTypes.STRING(150), allowNull: true },
      action: { type: DataTypes.STRING(60), allowNull: false },
      entityType: { type: DataTypes.STRING(40), allowNull: true },
      entityId: { type: DataTypes.INTEGER, allowNull: true },
      level: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "info" },
      message: { type: DataTypes.TEXT, allowNull: false },
      meta: { type: DataTypes.JSONB, allowNull: true },
      ipAddress: { type: DataTypes.STRING(45), allowNull: true },
      createdAt: DataTypes.DATE,
    },
    { sequelize, tableName: "audit_logs", updatedAt: false }
  );

  ContactMessage.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      mobile: { type: DataTypes.STRING(15), allowNull: false },
      email: { type: DataTypes.STRING(190), allowNull: true },
      message: { type: DataTypes.TEXT, allowNull: false },
      status: { type: DataTypes.ENUM("new", "read", "closed"), allowNull: false, defaultValue: "new" },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "contact_messages" }
  );
}
