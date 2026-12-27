"use strict";

/** Exam attempts, per-question answers, and evaluated results. */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };

    await queryInterface.createTable("exam_attempts", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      session_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exam_sessions", key: "id" },
        onDelete: "CASCADE",
      },
      student_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "students", key: "id" },
        onDelete: "RESTRICT",
      },
      status: {
        type: Sequelize.ENUM("in_progress", "submitted", "auto_submitted"),
        allowNull: false,
        defaultValue: "in_progress",
      },
      started_at: { type: Sequelize.DATE, allowNull: false },
      submitted_at: { type: Sequelize.DATE, allowNull: true },
      last_activity_at: { type: Sequelize.DATE, allowNull: true },
      question_order: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      option_order: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
      tab_switches: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      disconnects: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      submission_code: { type: Sequelize.STRING(40), allowNull: true, unique: true },
      ip_address: { type: Sequelize.STRING(45), allowNull: true },
      user_agent: { type: Sequelize.STRING(255), allowNull: true },
      ...ts,
    });
    await queryInterface.addIndex("exam_attempts", ["session_id", "student_id"], {
      unique: true,
      name: "exam_attempts_session_student_unique",
    });

    await queryInterface.createTable("attempt_answers", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      attempt_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exam_attempts", key: "id" },
        onDelete: "CASCADE",
      },
      question_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "questions", key: "id" },
        onDelete: "RESTRICT",
      },
      selected_option: { type: Sequelize.SMALLINT, allowNull: true },
      marked_for_review: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      visited: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      answered_at: { type: Sequelize.DATE, allowNull: true },
      ...ts,
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE attempt_answers ADD CONSTRAINT attempt_answers_option_range CHECK (selected_option IS NULL OR selected_option BETWEEN 0 AND 3);"
    );
    await queryInterface.addIndex("attempt_answers", ["attempt_id", "question_id"], {
      unique: true,
      name: "attempt_answers_attempt_question_unique",
    });

    await queryInterface.createTable("results", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      session_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exam_sessions", key: "id" },
        onDelete: "CASCADE",
      },
      exam_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "exams", key: "id" },
        onDelete: "CASCADE",
      },
      student_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "students", key: "id" },
        onDelete: "RESTRICT",
      },
      attempt_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "exam_attempts", key: "id" },
        onDelete: "SET NULL",
      },
      roll_no: { type: Sequelize.STRING(20), allowNull: true },
      scorecard_no: { type: Sequelize.STRING(40), allowNull: true, unique: true },
      verify_hash: { type: Sequelize.STRING(64), allowNull: true },
      total_score: { type: Sequelize.DECIMAL(8, 2), allowNull: false, defaultValue: 0 },
      max_score: { type: Sequelize.DECIMAL(8, 2), allowNull: false, defaultValue: 0 },
      attempted: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      correct: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      incorrect: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      unattempted: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      accuracy: { type: Sequelize.DECIMAL(6, 2), allowNull: true },
      percentage: { type: Sequelize.DECIMAL(6, 2), allowNull: true },
      percentile: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
      subject_scores: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
      overall_rank: { type: Sequelize.INTEGER, allowNull: true },
      overall_total: { type: Sequelize.INTEGER, allowNull: true },
      batch_rank: { type: Sequelize.INTEGER, allowNull: true },
      batch_total: { type: Sequelize.INTEGER, allowNull: true },
      category: { type: Sequelize.STRING(20), allowNull: true },
      category_rank: { type: Sequelize.INTEGER, allowNull: true },
      qualified: { type: Sequelize.BOOLEAN, allowNull: true },
      scorecard_generated_at: { type: Sequelize.DATE, allowNull: true },
      downloads: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...ts,
    });
    await queryInterface.addIndex("results", ["session_id", "student_id"], {
      unique: true,
      name: "results_session_student_unique",
    });
    await queryInterface.addIndex("results", ["exam_id"]);
    await queryInterface.addIndex("results", ["student_id"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("results");
    await queryInterface.dropTable("attempt_answers");
    await queryInterface.dropTable("exam_attempts");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_exam_attempts_status";');
  },
};
