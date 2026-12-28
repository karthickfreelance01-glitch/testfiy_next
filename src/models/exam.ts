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
import type { Question, Subject } from "./catalog";

/** Batches, examinations and exam sessions (an exam held for one batch). */

export const BATCH_STATUSES = ["draft", "scheduled", "live", "completed"] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export class Batch extends Model<InferAttributes<Batch>, InferCreationAttributes<Batch>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare capacity: CreationOptional<number>;
  declare startDate: string | null;
  declare endDate: string | null;
  declare status: CreationOptional<BatchStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare sessions?: NonAttribute<ExamSession[]>;
}

export class Exam extends Model<InferAttributes<Exam>, InferCreationAttributes<Exam>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare title: string;
  declare syllabus: string | null;
  declare instructions: string | null;
  declare durationMinutes: CreationOptional<number>;
  declare positiveMarks: CreationOptional<number>;
  declare negativeMarks: CreationOptional<number>;
  declare allowResume: CreationOptional<boolean>;
  declare shuffleQuestions: CreationOptional<boolean>;
  declare shuffleOptions: CreationOptional<boolean>;
  declare showExplanations: CreationOptional<boolean>;
  declare paperGeneratedAt: Date | null;
  declare createdBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare subjects?: NonAttribute<ExamSubject[]>;
  declare sessions?: NonAttribute<ExamSession[]>;
  declare questions?: NonAttribute<ExamQuestion[]>;
}

export class ExamSubject extends Model<
  InferAttributes<ExamSubject>,
  InferCreationAttributes<ExamSubject>
> {
  declare id: CreationOptional<number>;
  declare examId: ForeignKey<Exam["id"]>;
  declare subjectId: ForeignKey<Subject["id"]>;
  declare questionCount: number;
  declare easyPct: CreationOptional<number>;
  declare mediumPct: CreationOptional<number>;
  declare hardPct: CreationOptional<number>;
  declare selectionMode: CreationOptional<"random" | "manual">;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare subject?: NonAttribute<Subject>;
}

export class ExamQuestion extends Model<
  InferAttributes<ExamQuestion>,
  InferCreationAttributes<ExamQuestion>
> {
  declare id: CreationOptional<number>;
  declare examId: ForeignKey<Exam["id"]>;
  declare questionId: ForeignKey<Question["id"]>;
  declare subjectId: ForeignKey<Subject["id"]>;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare question?: NonAttribute<Question>;
  declare subject?: NonAttribute<Subject>;
}

export const SESSION_STATUSES = ["draft", "scheduled", "live", "stopped", "ended"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const RESULT_STATUSES = ["not_ready", "pending", "approved", "published"] as const;
export type ResultStatus = (typeof RESULT_STATUSES)[number];

export class ExamSession extends Model<
  InferAttributes<ExamSession>,
  InferCreationAttributes<ExamSession>
> {
  declare id: CreationOptional<number>;
  declare examId: ForeignKey<Exam["id"]>;
  declare batchId: ForeignKey<Batch["id"]>;
  declare scheduledDate: string | null;
  declare startTime: string | null;
  declare endTime: string | null;
  declare registrationOpen: CreationOptional<boolean>;
  declare status: CreationOptional<SessionStatus>;
  declare startedAt: Date | null;
  declare endsAt: Date | null;
  declare stoppedAt: Date | null;
  declare remainingSeconds: number | null;
  declare endedAt: Date | null;
  declare resultStatus: CreationOptional<ResultStatus>;
  declare evaluatedAt: Date | null;
  declare approvedAt: Date | null;
  declare approvedBy: number | null;
  declare publishedAt: Date | null;
  declare publishedBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare exam?: NonAttribute<Exam>;
  declare batch?: NonAttribute<Batch>;
}

/** A student assigned to a session individually, on top of its batch. */
export class SessionStudent extends Model<InferAttributes<SessionStudent>, InferCreationAttributes<SessionStudent>> {
  declare id: CreationOptional<number>;
  declare sessionId: number;
  declare studentId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initExamModels(sequelize: Sequelize) {
  SessionStudent.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      sessionId: { type: DataTypes.INTEGER, allowNull: false },
      studentId: { type: DataTypes.INTEGER, allowNull: false },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "session_students" }
  );

  Batch.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(80), allowNull: false },
      capacity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 250 },
      startDate: { type: DataTypes.DATEONLY, allowNull: true },
      endDate: { type: DataTypes.DATEONLY, allowNull: true },
      status: { type: DataTypes.ENUM(...BATCH_STATUSES), allowNull: false, defaultValue: "draft" },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "batches" }
  );

  Exam.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      title: { type: DataTypes.STRING(200), allowNull: false },
      syllabus: { type: DataTypes.STRING(120), allowNull: true },
      instructions: { type: DataTypes.TEXT, allowNull: true },
      durationMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 200 },
      positiveMarks: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 4 },
      negativeMarks: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 1 },
      allowResume: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      shuffleQuestions: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      shuffleOptions: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      showExplanations: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      paperGeneratedAt: { type: DataTypes.DATE, allowNull: true },
      createdBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "exams" }
  );

  ExamSubject.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      questionCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 45 },
      easyPct: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 30 },
      mediumPct: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 50 },
      hardPct: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 20 },
      selectionMode: {
        type: DataTypes.ENUM("random", "manual"),
        allowNull: false,
        defaultValue: "random",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "exam_subjects" }
  );

  ExamQuestion.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "exam_questions" }
  );

  ExamSession.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      scheduledDate: { type: DataTypes.DATEONLY, allowNull: true },
      startTime: { type: DataTypes.TIME, allowNull: true },
      endTime: { type: DataTypes.TIME, allowNull: true },
      registrationOpen: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      status: { type: DataTypes.ENUM(...SESSION_STATUSES), allowNull: false, defaultValue: "draft" },
      startedAt: { type: DataTypes.DATE, allowNull: true },
      endsAt: { type: DataTypes.DATE, allowNull: true },
      stoppedAt: { type: DataTypes.DATE, allowNull: true },
      remainingSeconds: { type: DataTypes.INTEGER, allowNull: true },
      endedAt: { type: DataTypes.DATE, allowNull: true },
      resultStatus: {
        type: DataTypes.ENUM(...RESULT_STATUSES),
        allowNull: false,
        defaultValue: "not_ready",
      },
      evaluatedAt: { type: DataTypes.DATE, allowNull: true },
      approvedAt: { type: DataTypes.DATE, allowNull: true },
      approvedBy: { type: DataTypes.INTEGER, allowNull: true },
      publishedAt: { type: DataTypes.DATE, allowNull: true },
      publishedBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "exam_sessions" }
  );
}
