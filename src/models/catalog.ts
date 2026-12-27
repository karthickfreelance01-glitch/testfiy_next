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

/** Fee plans, subjects, topics and the question bank. */

export class Plan extends Model<InferAttributes<Plan>, InferCreationAttributes<Plan>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare price: number;
  declare examsIncluded: number;
  declare features: CreationOptional<string[]>;
  declare isFeatured: CreationOptional<boolean>;
  declare sortOrder: CreationOptional<number>;
  declare validUntil: string | null;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Subject extends Model<InferAttributes<Subject>, InferCreationAttributes<Subject>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare shortName: string;
  declare icon: string | null;
  declare tone: string | null;
  declare sortOrder: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare topics?: NonAttribute<Topic[]>;
}

export class Topic extends Model<InferAttributes<Topic>, InferCreationAttributes<Topic>> {
  declare id: CreationOptional<number>;
  declare subjectId: ForeignKey<Subject["id"]>;
  declare name: string;
  declare classLevel: CreationOptional<"XI" | "XII">;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare subject?: NonAttribute<Subject>;
}

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const QUESTION_STATUSES = ["active", "draft", "inactive", "archived"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export class Question extends Model<InferAttributes<Question>, InferCreationAttributes<Question>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare subjectId: ForeignKey<Subject["id"]>;
  declare topicId: ForeignKey<Topic["id"]>;
  declare difficulty: CreationOptional<Difficulty>;
  declare title: string | null;
  declare questionText: string;
  declare imagePath: string | null;
  declare optionA: string;
  declare optionB: string;
  declare optionC: string;
  declare optionD: string;
  declare correctOption: number;
  declare positiveMarks: CreationOptional<number>;
  declare negativeMarks: CreationOptional<number>;
  declare explanation: string | null;
  declare status: CreationOptional<QuestionStatus>;
  declare createdBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare subject?: NonAttribute<Subject>;
  declare topic?: NonAttribute<Topic>;

  get options(): NonAttribute<string[]> {
    return [this.optionA, this.optionB, this.optionC, this.optionD];
  }
}

export const PDF_SUBJECTS = ["Physics", "Chemistry", "Biology", "All subjects"] as const;
export type PdfSubject = (typeof PDF_SUBJECTS)[number];

export class QuestionPdf extends Model<InferAttributes<QuestionPdf>, InferCreationAttributes<QuestionPdf>> {
  declare id: CreationOptional<number>;
  declare title: string;
  declare subject: CreationOptional<string>;
  declare filePath: string;
  declare size: CreationOptional<number>;
  declare isVisible: CreationOptional<boolean>;
  declare createdBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

/** An uploaded picture that questions (and import files) can refer to. */
export class QuestionImage extends Model<InferAttributes<QuestionImage>, InferCreationAttributes<QuestionImage>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare filePath: string;
  declare size: CreationOptional<number>;
  declare createdBy: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initCatalogModels(sequelize: Sequelize) {
  QuestionPdf.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      title: { type: DataTypes.STRING(120), allowNull: false },
      subject: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "All subjects" },
      filePath: { type: DataTypes.STRING(255), allowNull: false },
      size: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      isVisible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "question_pdfs" }
  );

  QuestionImage.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      filePath: { type: DataTypes.STRING(255), allowNull: false },
      size: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "question_images" }
  );

  Plan.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(120), allowNull: false },
      description: { type: DataTypes.STRING(255), allowNull: true },
      price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      examsIncluded: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      features: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      isFeatured: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      validUntil: { type: DataTypes.DATEONLY, allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "plans" }
  );

  Subject.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: DataTypes.STRING(10), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(80), allowNull: false },
      shortName: { type: DataTypes.STRING(40), allowNull: false },
      icon: { type: DataTypes.STRING(40), allowNull: true },
      tone: { type: DataTypes.STRING(20), allowNull: true },
      sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "subjects" }
  );

  Topic.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false },
      classLevel: { type: DataTypes.ENUM("XI", "XII"), allowNull: false, defaultValue: "XI" },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "topics" }
  );

  Question.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      difficulty: { type: DataTypes.ENUM(...DIFFICULTIES), allowNull: false, defaultValue: "medium" },
      title: { type: DataTypes.STRING(200), allowNull: true },
      questionText: { type: DataTypes.TEXT, allowNull: false },
      imagePath: { type: DataTypes.STRING(255), allowNull: true },
      optionA: { type: DataTypes.TEXT, allowNull: false },
      optionB: { type: DataTypes.TEXT, allowNull: false },
      optionC: { type: DataTypes.TEXT, allowNull: false },
      optionD: { type: DataTypes.TEXT, allowNull: false },
      correctOption: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 0, max: 3 } },
      positiveMarks: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 4 },
      negativeMarks: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 1 },
      explanation: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.ENUM(...QUESTION_STATUSES), allowNull: false, defaultValue: "active" },
      createdBy: { type: DataTypes.INTEGER, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, tableName: "questions" }
  );
}
