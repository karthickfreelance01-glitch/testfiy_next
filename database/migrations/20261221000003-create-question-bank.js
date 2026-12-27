"use strict";

/** Subjects -> topics -> questions (the question bank). */
module.exports = {
  async up(queryInterface, Sequelize) {
    const ts = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("NOW") },
    };

    await queryInterface.createTable("subjects", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: Sequelize.STRING(10), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(80), allowNull: false },
      short_name: { type: Sequelize.STRING(40), allowNull: false },
      icon: { type: Sequelize.STRING(40), allowNull: true },
      tone: { type: Sequelize.STRING(20), allowNull: true },
      sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...ts,
    });

    await queryInterface.createTable("topics", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      subject_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "subjects", key: "id" },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      name: { type: Sequelize.STRING(120), allowNull: false },
      class_level: { type: Sequelize.ENUM("XI", "XII"), allowNull: false, defaultValue: "XI" },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });
    await queryInterface.addIndex("topics", ["subject_id", "name"], {
      unique: true,
      name: "topics_subject_name_unique",
    });

    await queryInterface.createTable("questions", {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      code: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      subject_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "subjects", key: "id" },
        onDelete: "RESTRICT",
      },
      topic_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "topics", key: "id" },
        onDelete: "RESTRICT",
      },
      difficulty: {
        type: Sequelize.ENUM("easy", "medium", "hard"),
        allowNull: false,
        defaultValue: "medium",
      },
      title: { type: Sequelize.STRING(200), allowNull: true },
      question_text: { type: Sequelize.TEXT, allowNull: false },
      image_path: { type: Sequelize.STRING(255), allowNull: true },
      option_a: { type: Sequelize.TEXT, allowNull: false },
      option_b: { type: Sequelize.TEXT, allowNull: false },
      option_c: { type: Sequelize.TEXT, allowNull: false },
      option_d: { type: Sequelize.TEXT, allowNull: false },
      correct_option: { type: Sequelize.SMALLINT, allowNull: false },
      positive_marks: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 4 },
      negative_marks: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 1 },
      explanation: { type: Sequelize.TEXT, allowNull: true },
      status: {
        type: Sequelize.ENUM("active", "draft", "inactive", "archived"),
        allowNull: false,
        defaultValue: "active",
      },
      created_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "users", key: "id" },
        onDelete: "SET NULL",
      },
      ...ts,
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE questions ADD CONSTRAINT questions_correct_option_range CHECK (correct_option BETWEEN 0 AND 3);"
    );
    await queryInterface.addIndex("questions", ["subject_id", "status"]);
    await queryInterface.addIndex("questions", ["topic_id"]);
    await queryInterface.addIndex("questions", ["difficulty"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("questions");
    await queryInterface.dropTable("topics");
    await queryInterface.dropTable("subjects");
    for (const t of ["enum_questions_difficulty", "enum_questions_status", "enum_topics_class_level"]) {
      await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${t}";`);
    }
  },
};
