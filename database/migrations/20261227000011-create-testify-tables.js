"use strict";

/**
 * Question PDFs (shown to students in Question Bank), the question image
 * library, and students assigned to an exam session individually (on top of
 * the session's batch).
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

    await queryInterface.createTable("question_pdfs", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      title: { type: Sequelize.STRING(120), allowNull: false },
      subject: { type: Sequelize.STRING(20), allowNull: false, defaultValue: "All subjects" },
      file_path: { type: Sequelize.STRING(255), allowNull: false },
      size: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      is_visible: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: userRef,
      ...ts,
    });

    await queryInterface.createTable("question_images", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(120), allowNull: false, unique: true },
      file_path: { type: Sequelize.STRING(255), allowNull: false },
      size: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      created_by: userRef,
      ...ts,
    });

    await queryInterface.createTable("session_students", {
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
        onDelete: "CASCADE",
      },
      ...ts,
    });
    await queryInterface.addIndex("session_students", ["session_id", "student_id"], {
      unique: true,
      name: "session_students_unique",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("session_students");
    await queryInterface.dropTable("question_images");
    await queryInterface.dropTable("question_pdfs");
  },
};
