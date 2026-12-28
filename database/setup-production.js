"use strict";

/**
 * First-time setup of a LIVE database. Run once, after `npm run db:migrate`:
 *
 *   npm run db:setup
 *
 * Adds only what the application cannot work without: the institution record,
 * fee plans, the four subjects with their topics, the email templates and one
 * administrator account. No students, payments, examinations or results.
 *
 * Never run `npm run db:seed` on a live server: it loads sample records.
 * Running this script again is safe; existing rows are left as they are.
 */
require("dotenv").config();
const readline = require("readline");
const bcrypt = require("bcryptjs");
const { Sequelize, QueryTypes } = require("sequelize");

// Contact and tax details are left blank on purpose, so that placeholder values
// never reach the website or an invoice. Fill them in under Settings.
const INSTITUTION = {
  name: "TESTIFY",
  shortName: "TESTIFY",
  tagline: "Learn. Practice. Achieve.",
  portalTitle: "NEET Model Examination",
  email: "",
  phone: "",
  gstin: "",
  sacCode: "999293",
  address: "",
  announcement: "",
  logoPath: null,
};

// code, name, description, price (incl. GST), exams, features, featured
const PLANS = [
  ["single", "Single Model Exam", "One full-length model examination", 999, 1, ["1 live model examination", "Subject-wise analysis", "Batch rank & scorecard PDF", "Email & dashboard alerts"], false],
  ["series", "Model Exam Series", "3 model examinations", 1499, 3, ["3 live model examinations", "Detailed answer explanations", "Overall & category rank", "Performance trend report"], true],
  ["complete", "Complete + Grand Test", "Series plus a full-syllabus grand test", 2499, 4, ["3 model exams + 1 grand test", "All series benefits", "Priority result support", "Printed scorecard on request"], false],
];
const PLANS_VALID_UNTIL = "2027-03-31";

// code, name, short name, icon, tone
const SUBJECTS = [
  ["PHY", "Physics", "Physics", "zap", "navy"],
  ["CHE", "Chemistry", "Chemistry", "droplet", "teal"],
  ["BOT", "Biology (Botany)", "Botany", "flower", "green"],
  ["ZOO", "Biology (Zoology)", "Zoology", "bug", "violet"],
];

const TOPICS = {
  PHY: { XI: ["Units & Measurements", "Kinematics", "Laws of Motion", "Work, Energy & Power", "Gravitation", "Thermodynamics"], XII: ["Current Electricity", "Optics", "Modern Physics"] },
  CHE: { XI: ["Some Basic Concepts", "Atomic Structure", "Chemical Bonding", "Thermodynamics", "Equilibrium", "Organic Chemistry"], XII: ["Coordination Compounds", "Biomolecules"] },
  BOT: { XI: ["Cell Biology", "Plant Kingdom", "Plant Physiology"], XII: ["Genetics", "Molecular Basis of Inheritance", "Ecology", "Plant Reproduction"] },
  ZOO: { XI: ["Animal Kingdom", "Structural Organisation", "Human Physiology"], XII: ["Human Reproduction", "Evolution", "Human Health & Disease", "Biotechnology"] },
};

const sign = "\n\nRegards,\nExamination Cell, TESTIFY";
// key, name, subject, body
const TEMPLATES = [
  ["registration.success", "Registration successful", "Welcome to TESTIFY NEET Model Examination, {{name}}",
    "Dear {{name}},\n\nThank you for registering for the NEET Model Examination series.\nRegistration No.: {{reg_no}}\n\nPay the examination fee to confirm your seat."],
  ["payment.success", "Payment confirmation", "Payment received: {{invoice_no}}",
    "Dear {{name}},\n\nWe have received your payment of {{amount}} for the NEET Model Examination series.\nRegistration No.: {{reg_no}}\nTransaction ID: {{txn_id}}\n\nYour invoice is attached as a PDF."],
  ["payment.failed", "Payment failed", "Payment failed for {{reg_no}}",
    "Dear {{name}},\n\nYour payment of {{amount}} could not be completed. No amount was deducted. Please log in and try again."],
  ["account.activate", "Account activation", "Activate your account and set your password",
    "Dear {{name}},\n\nYour seat is confirmed. Set your password using the secure link below. The link expires in 24 hours.\n\n{{link}}\n\nRegistration No.: {{reg_no}}"],
  ["exam.scheduled", "Examination scheduled", "{{exam_title}} scheduled on {{date}}",
    "Dear {{name}},\n\n{{exam_title}} is scheduled on {{date}}. Read the instructions on your dashboard before the examination."],
  ["exam.started", "Examination started", "{{exam_title}} is now LIVE",
    "Dear {{name}},\n\n{{exam_title}} is now live for your batch. Log in to your dashboard to start."],
  ["result.published", "Result published", "Your result for {{exam_title}} is out",
    "Dear {{name}},\n\nThe result of {{exam_title}} has been published. Log in to view your result and download your scorecard."],
  ["password.reset", "Password reset", "Reset your password",
    "Dear {{name}},\n\nUse the link below to reset your password. The link expires in 1 hour. If you did not ask for this, ignore this email.\n\n{{link}}"],
];

/** Ask on the terminal. With `hidden`, typed characters are not shown. */
function ask(question, hidden = false) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    if (hidden) rl._writeToOutput = () => {};
  });
}

async function askAdmin() {
  console.log("\nCreate the administrator account.");
  const name = (await ask("Full name: ")).trim();
  const email = (await ask("Email: ")).trim().toLowerCase();
  const password = await ask("Password (at least 10 characters, not shown): ", true);
  const again = await ask("Password again: ", true);
  if (!name) throw new Error("Enter a name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (password.length < 10 || password.length > 128) throw new Error("The password must be 10 to 128 characters.");
  if (password !== again) throw new Error("The passwords do not match.");
  return { name, email, password };
}

async function setup(sequelize, getAdmin) {
  await sequelize.transaction(async (transaction) => {
    const rows = (sql, replacements = {}) => sequelize.query(sql, { replacements, transaction, type: QueryTypes.SELECT });
    const exec = (sql, replacements = {}) => sequelize.query(sql, { replacements, transaction });

    await exec(
      "INSERT INTO settings (key, value, created_at, updated_at) VALUES ('institution', CAST(:value AS jsonb), now(), now()) ON CONFLICT (key) DO NOTHING",
      { value: JSON.stringify(INSTITUTION) }
    );

    for (const [i, [code, name, description, price, exams, features, featured]] of PLANS.entries()) {
      await exec(
        `INSERT INTO plans (code, name, description, price, exams_included, features, is_featured, sort_order, valid_until, is_active, created_at, updated_at)
         VALUES (:code, :name, :description, :price, :exams, CAST(:features AS jsonb), :featured, :sort, :until, true, now(), now())
         ON CONFLICT (code) DO NOTHING`,
        { code, name, description, price, exams, features: JSON.stringify(features), featured, sort: i + 1, until: PLANS_VALID_UNTIL }
      );
    }

    for (const [i, [code, name, shortName, icon, tone]] of SUBJECTS.entries()) {
      await exec(
        `INSERT INTO subjects (code, name, short_name, icon, tone, sort_order, created_at, updated_at)
         VALUES (:code, :name, :shortName, :icon, :tone, :sort, now(), now())
         ON CONFLICT (code) DO NOTHING`,
        { code, name, shortName, icon, tone, sort: i + 1 }
      );
      const [subject] = await rows("SELECT id FROM subjects WHERE code = :code", { code });
      for (const [level, names] of Object.entries(TOPICS[code])) {
        for (const topic of names) {
          await exec(
            `INSERT INTO topics (subject_id, name, class_level, is_active, created_at, updated_at)
             SELECT :sid, :topic, :level, true, now(), now()
             WHERE NOT EXISTS (SELECT 1 FROM topics WHERE subject_id = :sid AND lower(name) = lower(:topic))`,
            { sid: subject.id, topic, level }
          );
        }
      }
    }

    for (const [key, name, subject, body] of TEMPLATES) {
      await exec(
        `INSERT INTO email_templates (key, name, subject, body, is_active, created_at, updated_at)
         VALUES (:key, :name, :subject, :body, true, now(), now())
         ON CONFLICT (key) DO NOTHING`,
        { key, name, subject, body: body + sign }
      );
    }

    const [existing] = await rows("SELECT email FROM users WHERE role = 'super_admin' AND deleted_at IS NULL LIMIT 1");
    if (existing) {
      console.log("A super administrator already exists; no account was created.");
      return;
    }
    const admin = await getAdmin();
    const [taken] = await rows("SELECT 1 AS found FROM users WHERE email = :email AND deleted_at IS NULL", { email: admin.email });
    if (taken) throw new Error("That email address already belongs to an account.");
    await exec(
      `INSERT INTO users (name, email, password_hash, role, status, avatar_color, token_version, activated_at, created_at, updated_at)
       VALUES (:name, :email, :hash, 'super_admin', 'active', '#123274', 0, now(), now(), now())`,
      { name: admin.name, email: admin.email, hash: bcrypt.hashSync(admin.password, 12) }
    );
    console.log(`Administrator created: ${admin.email}`);
  });
}

module.exports = { setup };

if (require.main === module) {
  (async () => {
    if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env first.");
    const sequelize = new Sequelize(process.env.DATABASE_URL, {
      dialect: "postgres",
      logging: false,
      dialectOptions: process.env.DB_SSL === "true" ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    });
    try {
      await setup(sequelize, askAdmin);
      console.log("Setup finished.");
    } finally {
      await sequelize.close();
    }
  })().catch((err) => {
    console.error(`Setup failed, nothing was saved: ${err.message}`);
    process.exit(1);
  });
}
