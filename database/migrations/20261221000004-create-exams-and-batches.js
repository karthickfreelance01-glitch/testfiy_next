"use strict";

/**
 * Batches, examinations, their subject configuration, the generated question
 * paper, and exam sessions (one exam held for one batch, with live state).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };
    const userRef = {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
    };

    await queryInterface.createTable("batches", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(80), allowNull: false },
      capacity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 250 },
      start_date: { type: Sequelize.DATEONLY, allowNull: true },
      end_date: { type: Sequelize.DATEONLY, allowNull: true },
      status: {
        type: Sequelize.ENUM("draft", "scheduled", "live", "completed"),
        allowNull: false,
        defaultValue: "draft",
      },
      ...ts,
    });

    await queryInterface.createTable("exams", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      title: { type: Sequelize.STRING(200), allowNull: false },
      syllabus: { type: Sequelize.STRING(120), allowNull: true },
      instructions: { type: Sequelize.TEXT, allowNull: true },
      duration_minutes: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 200 },
      positive_marks: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 4 },
      negative_marks: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 1 },
      allow_resume: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      shuffle_questions: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      shuffle_options: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      show_explanations: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      paper_generated_at: { type: Sequelize.DATE, allowNull: true },
      created_by: userRef,
      ...ts,
    });

    await queryInterface.createTable("exam_subjects", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      exam_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exams", key: "id" },
        onDelete: "CASCADE",
      },
      subject_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "subjects", key: "id" },
        onDelete: "RESTRICT",
      },
      question_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 45 },
      easy_pct: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 30 },
      medium_pct: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 50 },
      hard_pct: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 20 },
      selection_mode: {
        type: Sequelize.ENUM("random", "manual"),
        allowNull: false,
        defaultValue: "random",
      },
      ...ts,
    });
    await queryInterface.addIndex("exam_subjects", ["exam_id", "subject_id"], {
      unique: true,
      name: "exam_subjects_exam_subject_unique",
    });

    await queryInterface.createTable("exam_questions", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      exam_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exams", key: "id" },
        onDelete: "CASCADE",
      },
      question_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "questions", key: "id" },
        onDelete: "RESTRICT",
      },
      subject_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "subjects", key: "id" },
        onDelete: "RESTRICT",
      },
      sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...ts,
    });
    await queryInterface.addIndex("exam_questions", ["exam_id", "question_id"], {
      unique: true,
      name: "exam_questions_exam_question_unique",
    });

    await queryInterface.createTable("exam_sessions", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      exam_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exams", key: "id" },
        onDelete: "CASCADE",
      },
      batch_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "batches", key: "id" },
        onDelete: "RESTRICT",
      },
      scheduled_date: { type: Sequelize.DATEONLY, allowNull: true },
      start_time: { type: Sequelize.TIME, allowNull: true },
      end_time: { type: Sequelize.TIME, allowNull: true },
      registration_open: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      status: {
        type: Sequelize.ENUM("draft", "scheduled", "live", "stopped", "ended"),
        allowNull: false,
        defaultValue: "draft",
      },
      started_at: { type: Sequelize.DATE, allowNull: true },
      ends_at: { type: Sequelize.DATE, allowNull: true },
      stopped_at: { type: Sequelize.DATE, allowNull: true },
      remaining_seconds: { type: Sequelize.INTEGER, allowNull: true },
      ended_at: { type: Sequelize.DATE, allowNull: true },
      result_status: {
        type: Sequelize.ENUM("not_ready", "pending", "approved", "published"),
        allowNull: false,
        defaultValue: "not_ready",
      },
      evaluated_at: { type: Sequelize.DATE, allowNull: true },
      approved_at: { type: Sequelize.DATE, allowNull: true },
      approved_by: userRef,
      published_at: { type: Sequelize.DATE, allowNull: true },
      published_by: userRef,
      ...ts,
    });
    await queryInterface.addIndex("exam_sessions", ["exam_id", "batch_id"], {
      unique: true,
      name: "exam_sessions_exam_batch_unique",
    });
    await queryInterface.addIndex("exam_sessions", ["status"]);
    await queryInterface.addIndex("exam_sessions", ["batch_id"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("exam_sessions");
    await queryInterface.dropTable("exam_questions");
    await queryInterface.dropTable("exam_subjects");
    await queryInterface.dropTable("exams");
    await queryInterface.dropTable("batches");
    for (const t of [
      "enum_exam_sessions_status",
      "enum_exam_sessions_result_status",
      "enum_exam_subjects_selection_mode",
      "enum_batches_status",
    ]) {
      await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${t}";`);
    }
  },
};
