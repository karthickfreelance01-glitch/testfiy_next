"use strict";

/**
 * The TESTIFY update of the design: new institution branding, the question
 * PDFs, the question image library and the image based questions.
 * Files come from database/assets and are copied into storage/uploads.
 * Login email addresses are not changed.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ASSETS = path.join(__dirname, "..", "assets");
const UPLOADS = path.join(__dirname, "..", "..", "storage", "uploads");

function copy(from, folder, name) {
  fs.mkdirSync(path.join(UPLOADS, folder), { recursive: true });
  fs.copyFileSync(from, path.join(UPLOADS, folder, name));
  return { path: `${folder}/${name}`, size: fs.statSync(from).size };
}

const pdfSubject = (title) =>
  /physics/i.test(title) ? "Physics" : /chemistry/i.test(title) ? "Chemistry" : /biology|botany|zoology/i.test(title) ? "Biology" : "All subjects";

// [subject code, topic, difficulty, image, question, options, correct index, explanation]
const IMAGE_QUESTIONS = [
  ["PHY", "Current Electricity", "medium", "physics-resistor-network.png", "The equivalent resistance between A and B in the circuit is:", ["13 Ω", "6 Ω", "9 Ω", "4 Ω"], 1, "6 Ω and 3 Ω in parallel give 2 Ω. With 4 Ω in series, the total is 6 Ω."],
  ["CHE", "Chemical Kinetics", "medium", "chemistry-energy-profile.png", "The activation energy of the forward reaction shown in the figure is:", ["120 kJ mol⁻¹", "100 kJ mol⁻¹", "80 kJ mol⁻¹", "20 kJ mol⁻¹"], 2, "Activation energy = 120 − 40 = 80 kJ mol⁻¹"],
  ["BOT", "Cell Division", "easy", "botany-cell-division-stage.png", "The stage of mitosis shown in the figure is:", ["Prophase", "Anaphase", "Telophase", "Metaphase"], 3, "The chromosomes are lined up at the equator of the cell, so it is metaphase."],
  ["ZOO", "Circulation", "easy", "zoology-ecg-wave.png", "The wave marked X in this ECG shows:", ["Depolarisation of the atria", "Depolarisation of the ventricles", "Repolarisation of the ventricles", "Closing of the heart valves"], 0, "X is the P wave. It shows the depolarisation of the atria."],
];

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    await sequelize.transaction(async (transaction) => {
      const run = async (sql, replacements = {}) => (await sequelize.query(sql, { replacements, transaction }))[0];

      // ------------------------------------------------------------ branding
      const patchSetting = (key, patch) =>
        run("UPDATE settings SET value = value || CAST(:patch AS jsonb) WHERE key = :key", { key, patch: JSON.stringify(patch) });
      await patchSetting("institution", { name: "TESTIFY", shortName: "TESTIFY", tagline: "Learn. Practice. Achieve.", email: "exams@testify.in" });
      await patchSetting("smtp", { fromName: "TESTIFY Exam Cell" });
      for (const from of ["Testify NEET Academy", "Testify NEET", "Macnus NEET Academy", "Macnus NEET"]) {
        await run(
          "UPDATE email_templates SET subject = replace(subject, :from, 'TESTIFY'), body = replace(body, :from, 'TESTIFY') WHERE subject LIKE :like OR body LIKE :like",
          { from, like: `%${from}%` }
        );
      }

      // ------------------------------------------------------- question PDFs
      const pdfs = fs.readdirSync(path.join(ASSETS, "pdfs")).filter((f) => /\.pdf$/i.test(f)).sort();
      const now = Date.now();
      for (const [i, file] of pdfs.entries()) {
        const title = file.replace(/^\d+[\s._-]*/, "").replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim();
        const stored = copy(path.join(ASSETS, "pdfs", file), "pdfs", `${crypto.randomUUID()}.pdf`);
        // Newest first in the lists, so the first file gets the latest time.
        const at = new Date(now - i);
        await run(
          "INSERT INTO question_pdfs (title, subject, file_path, size, is_visible, created_at, updated_at) VALUES (:title, :subject, :path, :size, true, :at, :at)",
          { title, subject: pdfSubject(title), path: stored.path, size: stored.size, at }
        );
      }

      // ------------------------------------------------------- image library
      const imageDir = path.join(ASSETS, "question-images");
      for (const file of fs.readdirSync(imageDir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()) {
        const stored = copy(path.join(imageDir, file), "questions", file);
        await run(
          "INSERT INTO question_images (name, file_path, size) VALUES (:name, :path, :size) ON CONFLICT (name) DO NOTHING",
          { name: file, path: stored.path, size: stored.size }
        );
      }

      // --------------------------------------------- image based questions
      for (const [code, topicName, difficulty, image, text, options, correct, explanation] of IMAGE_QUESTIONS) {
        const [subject] = await run("SELECT id, sort_order FROM subjects WHERE code = :code", { code });
        if (!subject) continue;
        const exists = await run("SELECT id FROM questions WHERE question_text = :text AND image_path = :image", { text, image: `questions/${image}` });
        if (exists.length) continue;
        let [topic] = await run("SELECT id FROM topics WHERE subject_id = :sid AND lower(name) = lower(:name)", { sid: subject.id, name: topicName });
        if (!topic) {
          [topic] = await run(
            "INSERT INTO topics (subject_id, name, created_at, updated_at) VALUES (:sid, :name, now(), now()) RETURNING id",
            { sid: subject.id, name: topicName }
          );
        }
        const [{ max }] = await run("SELECT max(CAST(regexp_replace(code, '\\D', '', 'g') AS integer)) AS max FROM questions WHERE subject_id = :sid", { sid: subject.id });
        let n = Math.max(Number(max) || 0, (subject.sort_order || subject.id) * 1000) + 1;
        while ((await run("SELECT 1 FROM questions WHERE code = :c", { c: `Q-${n}` })).length) n++;
        await run(
          `INSERT INTO questions (code, subject_id, topic_id, difficulty, title, question_text, image_path, option_a, option_b, option_c, option_d,
             correct_option, positive_marks, negative_marks, explanation, status, created_at, updated_at)
           VALUES (:qcode, :sid, :tid, :difficulty, :title, :text, :image, :a, :b, :c, :d, :correct, 4, 1, :explanation, 'active', now(), now())`,
          {
            qcode: `Q-${n}`, sid: subject.id, tid: topic.id, difficulty, title: text.slice(0, 120), text, image: `questions/${image}`,
            a: options[0], b: options[1], c: options[2], d: options[3], correct, explanation,
          }
        );
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query("DELETE FROM question_pdfs");
    await queryInterface.sequelize.query("DELETE FROM question_images");
  },
};
