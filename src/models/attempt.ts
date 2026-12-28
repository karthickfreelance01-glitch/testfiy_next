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
import type { Question } from "./catalog";
import type { Exam, ExamSession } from "./exam";
import type { Student } from "./student";

/** A student's sitting of an exam session, their answers and the result. */

export const ATTEMPT_STATUSES = ["in_progress", "submitted", "auto_submitted"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export class ExamAttempt extends Model<
  InferAttributes<ExamAttempt>,
  InferCreationAttributes<ExamAttempt>
> {
  declare id: CreationOptional<number>;
  declare sessionId: ForeignKey<ExamSession["id"]>;
  declare studentId: ForeignKey<Student["id"]>;
  declare status: CreationOptional<AttemptStatus>;
  declare startedAt: Date;
  declare submittedAt: Date | null;
  declare lastActivityAt: Date | null;
  /** Question ids in the order this student sees them. */
  declare questionOrder: CreationOptional<number[]>;
  /** questionId -> display order of the original option indexes, e.g. [2,0,3,1]. */
  declare optionOrder: CreationOptional<Record<string, number[]>>;
  declare tabSwitches: CreationOptional<number>;
  declare disconnects: CreationOptional<number>;
  declare submissionCode: string | null;
  declare ipAddress: string | null;
  declare userAgent: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare session?: NonAttribute<ExamSession>;
  declare student?: NonAttribute<Student>;
  declare answers?: NonAttribute<AttemptAnswer[]>;
}

export class AttemptAnswer extends Model<
  InferAttributes<AttemptAnswer>,
  InferCreationAttributes<AttemptAnswer>
> {
  declare id: CreationOptional<number>;
  declare attemptId: ForeignKey<ExamAttempt["id"]>;
  declare questionId: ForeignKey<Question["id"]>;
  /** Original option index (0-3) as stored in the question bank. */
  declare selectedOption: number | null;
  declare markedForReview: CreationOptional<boolean>;
  declare visited: CreationOptional<boolean>;
  declare answeredAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export interface SubjectScore {
  /** Display name, stored for subjects an administrator added. */
  name?: string;
  score: number | null;
  max: number;
  attempted?: number;
  correct?: number;
  incorrect?: number;
  unattempted?: number;
  positive?: number;
  negative?: number;
  percentile?: number | null;
}
/** Keyed by subject code (PHY, CHE, BOT, ZOO and any added one) plus the derived "BIO" total. */
export type SubjectScores = Record<string, SubjectScore>;

export class Result extends Model<InferAttributes<Result>, InferCreationAttributes<Result>> {
  declare id: CreationOptional<number>;
  declare sessionId: ForeignKey<ExamSession["id"]>;
  declare examId: ForeignKey<Exam["id"]>;
  declare studentId: ForeignKey<Student["id"]>;
  declare attemptId: ForeignKey<ExamAttempt["id"]> | null;
  declare rollNo: string | null;
  declare scorecardNo: string | null;
  declare verifyHash: string | null;
  declare totalScore: number;
  declare maxScore: number;
  declare attempted: number;
  declare correct: number;
  declare incorrect: number;
  declare unattempted: number;
  declare accuracy: number | null;
  declare percentage: number | null;
  declare percentile: number | null;
  declare subjectScores: CreationOptional<SubjectScores>;
  declare overallRank: number | null;
  declare overallTotal: number | null;
  declare batchRank: number | null;
  declare batchTotal: number | null;
  declare category: string | null;
  declare categoryRank: number | null;
  declare qualified: boolean | null;
  declare scorecardGeneratedAt: Date | null;
  declare downloads: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare session?: NonAttribute<ExamSession>;
  declare exam?: NonAttribute<Exam>;
  declare student?: NonAttribute<Student>;
}

export function initAttemptModels(sequelize: Sequelize) {
  ExamAttempt.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      status: {
        type: DataTypes.ENUM(...ATTEMPT_STATUSES),
        allowNull: false,
        defaultValue: "in_progress",
      },
      startedAt: { type: DataTypes.DATE, allowNull: false },
      submittedAt: { type: DataTypes.DATE, allowNull: true },
      lastActivityAt: { type: DataTypes.DATE, allowNull: true },
      questionOrder: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      optionOrder: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      tabSwitches: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      disconnects: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      submissionCode: { type: DataTypes.STRING(40), allowNull: true, unique: true },
      ipAddress: { type: DataTypes.STRING(45), allowNull: true },
      userAgent: { type: DataTypes.STRING(255), allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "exam_attempts" }
  );

  AttemptAnswer.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      selectedOption: { type: DataTypes.SMALLINT, allowNull: true, validate: { min: 0, max: 3 } },
      markedForReview: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      visited: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      answeredAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "attempt_answers" }
  );

  Result.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      rollNo: { type: DataTypes.STRING(20), allowNull: true },
      scorecardNo: { type: DataTypes.STRING(40), allowNull: true, unique: true },
      verifyHash: { type: DataTypes.STRING(64), allowNull: true },
      totalScore: { type: DataTypes.DECIMAL(8, 2), allowNull: false, defaultValue: 0 },
      maxScore: { type: DataTypes.DECIMAL(8, 2), allowNull: false, defaultValue: 0 },
      attempted: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      correct: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      incorrect: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      unattempted: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      accuracy: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
      percentage: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
      percentile: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
      subjectScores: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      overallRank: { type: DataTypes.INTEGER, allowNull: true },
      overallTotal: { type: DataTypes.INTEGER, allowNull: true },
      batchRank: { type: DataTypes.INTEGER, allowNull: true },
      batchTotal: { type: DataTypes.INTEGER, allowNull: true },
      category: { type: DataTypes.STRING(20), allowNull: true },
      categoryRank: { type: DataTypes.INTEGER, allowNull: true },
      qualified: { type: DataTypes.BOOLEAN, allowNull: true },
      scorecardGeneratedAt: { type: DataTypes.DATE, allowNull: true },
      downloads: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "results" }
  );
}
