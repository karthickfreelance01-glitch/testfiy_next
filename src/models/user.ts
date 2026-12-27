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
import type { Student } from "./student";

export const USER_ROLES = ["super_admin", "exam_controller", "accounts", "student"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const ADMIN_ROLES: UserRole[] = ["super_admin", "exam_controller", "accounts"];

export const USER_STATUSES = ["pending", "active", "inactive", "blocked"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare email: string;
  declare passwordHash: string;
  declare role: UserRole;
  declare status: CreationOptional<UserStatus>;
  declare avatarColor: string | null;
  declare tokenVersion: CreationOptional<number>;
  declare lastLoginAt: Date | null;
  declare activatedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;

  declare student?: NonAttribute<Student>;

  get isAdmin(): NonAttribute<boolean> {
    return ADMIN_ROLES.includes(this.role);
  }

  /** Public shape: never includes the password hash. */
  toSafeJSON() {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      role: this.role,
      status: this.status,
      avatarColor: this.avatarColor,
      lastLoginAt: this.lastLoginAt,
      activatedAt: this.activatedAt,
      createdAt: this.createdAt,
    };
  }
}

export class AccountToken extends Model<
  InferAttributes<AccountToken>,
  InferCreationAttributes<AccountToken>
> {
  declare id: CreationOptional<number>;
  declare userId: ForeignKey<User["id"]>;
  declare type: "activation" | "password_reset";
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: NonAttribute<User>;
}

export function initUserModels(sequelize: Sequelize) {
  User.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      email: {
        type: DataTypes.STRING(190),
        allowNull: false,
        set(v: string) {
          this.setDataValue("email", String(v).trim().toLowerCase());
        },
      },
      passwordHash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.ENUM(...USER_ROLES), allowNull: false },
      status: { type: DataTypes.ENUM(...USER_STATUSES), allowNull: false, defaultValue: "pending" },
      avatarColor: { type: DataTypes.STRING(9), allowNull: true },
      tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true },
      activatedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      deletedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "users", paranoid: true }
  );

  AccountToken.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      type: { type: DataTypes.ENUM("activation", "password_reset"), allowNull: false },
      tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      usedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "account_tokens" }
  );
}
