"use strict";

/**
 * Loads the data that existed in the Laravel prototype into PostgreSQL.
 *
 * The Laravel project had no database of its own: every page rendered sample
 * records from public/assets/js/data.js, config/neet.php and the Blade views.
 * Those records are reproduced here as faithfully as possible so the migrated
 * application starts with the same students, payments, questions, batches,
 * examinations, results, templates and notifications.
 *
 * Where the prototype left a value out (for example the per-subject split of
 * Biology for most students) the column is left NULL instead of being invented.
 *
 * Every seeded account (3 admins + 12 students) gets SEED_DEFAULT_PASSWORD.
 */
require("dotenv").config();
const bcrypt = require("bcryptjs");

const IST = (date, time = "12:00") => new Date(`${date}T${time}:00+05:30`);
const money = (n) => Math.round(n * 100) / 100;
const gst = (total) => {
  const taxable = money(total / 1.18);
  const tax = money(total - taxable);
  return { taxable, cgst: money(tax / 2), sgst: money(tax - money(tax / 2)) };
};

module.exports = {
  async up(queryInterface) {
    const password = process.env.SEED_DEFAULT_PASSWORD;
    if (!password || password.length < 8) {
      throw new Error("Set SEED_DEFAULT_PASSWORD (min 8 characters) in .env before seeding.");
    }
    const hash = bcrypt.hashSync(password, 12);
    const now = new Date();
    const q = queryInterface.sequelize;
    const insert = (table, rows) => queryInterface.bulkInsert(table, rows, {});
    const idMap = async (table, key) => {
      const [rows] = await q.query(`SELECT id, ${key} AS k FROM ${table}`);
      return Object.fromEntries(rows.map((r) => [r.k, r.id]));
    };

    // ---------------------------------------------------------------- settings
    await insert("settings", [
      {
        key: "institution",
        value: JSON.stringify({
          name: "Testify NEET Academy",
          shortName: "Testify NEET",
          tagline: "Model Examination",
          portalTitle: "NEET Model Examination",
          email: "exams@macnusneet.in",
          phone: "+91 98765 43210",
          gstin: "33ABCDE1234F1Z5",
          sacCode: "999293",
          address: "2nd Floor, Gandhi Road, Erode, Tamil Nadu 638001",
          announcement: "Registrations open for Model Exam 01 — closes 12 Dec",
          logoPath: null,
        }),
        created_at: now,
        updated_at: now,
      },
      {
        key: "payment",
        value: JSON.stringify({ mode: "test", keyId: "" }),
        created_at: now,
        updated_at: now,
      },
      {
        key: "smtp",
        value: JSON.stringify({
          host: "smtp.hostinger.com",
          port: 465,
          encryption: "SSL",
          username: "exams@macnusneet.in",
          fromName: "Testify NEET Exam Cell",
        }),
        created_at: now,
        updated_at: now,
      },
      {
        key: "exam_rules",
        value: JSON.stringify({
          defaultDuration: 200,
          positiveMarks: 4,
          negativeMarks: 1,
          autoSave: "every_answer",
          maxTabSwitchWarnings: 3,
          allowResume: true,
          autoSubmitOnTimeUp: true,
          requireResultApproval: true,
        }),
        created_at: now,
        updated_at: now,
      },
      {
        key: "scorecard",
        value: JSON.stringify({
          signatoryTitle: "Controller of Examinations",
          signatoryName: "S. Ramya",
          showPercentile: true,
          showCategoryRank: true,
          watermark: "MODEL EXAMINATION",
          logoPath: null,
          signaturePath: null,
        }),
        created_at: now,
        updated_at: now,
      },
    ]);

    // ------------------------------------------------------------------- plans
    await insert("plans", [
      {
        code: "single",
        name: "Single Model Exam",
        description: "One full-length model examination",
        price: 999,
        exams_included: 1,
        features: JSON.stringify([
          "1 live model examination",
          "Subject-wise analysis",
          "Batch rank & scorecard PDF",
          "Email & dashboard alerts",
        ]),
        is_featured: false,
        sort_order: 1,
        valid_until: "2027-03-31",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        code: "series",
        name: "Model Exam Series",
        description: "3 model examinations",
        price: 1499,
        exams_included: 3,
        features: JSON.stringify([
          "3 live model examinations",
          "Detailed answer explanations",
          "Overall & category rank",
          "Performance trend report",
        ]),
        is_featured: true,
        sort_order: 2,
        valid_until: "2027-03-31",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        code: "complete",
        name: "Complete + Grand Test",
        description: "Series plus a full-syllabus grand test",
        price: 2499,
        exams_included: 4,
        features: JSON.stringify([
          "3 model exams + 1 grand test",
          "All series benefits",
          "Priority result support",
          "Printed scorecard on request",
        ]),
        is_featured: false,
        sort_order: 3,
        valid_until: "2027-03-31",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);
    const planId = await idMap("plans", "code");
    const planByAmount = { 999: planId.single, 1499: planId.series, 2499: planId.complete };

    // --------------------------------------------------------- subjects/topics
    await insert("subjects", [
      { code: "PHY", name: "Physics", short_name: "Physics", icon: "zap", tone: "navy", sort_order: 1, created_at: now, updated_at: now },
      { code: "CHE", name: "Chemistry", short_name: "Chemistry", icon: "droplet", tone: "teal", sort_order: 2, created_at: now, updated_at: now },
      { code: "BOT", name: "Biology (Botany)", short_name: "Botany", icon: "flower", tone: "green", sort_order: 3, created_at: now, updated_at: now },
      { code: "ZOO", name: "Biology (Zoology)", short_name: "Zoology", icon: "bug", tone: "violet", sort_order: 4, created_at: now, updated_at: now },
    ]);
    const subjectId = await idMap("subjects", "code");

    // Topic lists from resources/views/admin/categories.blade.php
    const topics = {
      PHY: [["Units & Measurements", "XI"], ["Kinematics", "XI"], ["Laws of Motion", "XI"], ["Work, Energy & Power", "XI"], ["Gravitation", "XI"], ["Thermodynamics", "XI"], ["Current Electricity", "XII"], ["Optics", "XII"], ["Modern Physics", "XII"]],
      CHE: [["Some Basic Concepts", "XI"], ["Atomic Structure", "XI"], ["Chemical Bonding", "XI"], ["Thermodynamics", "XI"], ["Equilibrium", "XI"], ["Organic Chemistry", "XI"], ["Coordination Compounds", "XII"], ["Biomolecules", "XII"]],
      BOT: [["Cell Biology", "XI"], ["Plant Kingdom", "XI"], ["Plant Physiology", "XI"], ["Genetics", "XII"], ["Molecular Basis of Inheritance", "XII"], ["Ecology", "XII"], ["Plant Reproduction", "XII"]],
      ZOO: [["Animal Kingdom", "XI"], ["Structural Organisation", "XI"], ["Human Physiology", "XI"], ["Human Reproduction", "XII"], ["Evolution", "XII"], ["Human Health & Disease", "XII"], ["Biotechnology", "XII"]],
    };
    await insert(
      "topics",
      Object.entries(topics).flatMap(([code, list]) =>
        list.map(([name, cls]) => ({
          subject_id: subjectId[code],
          name,
          class_level: cls,
          is_active: true,
          created_at: now,
          updated_at: now,
        }))
      )
    );
    const [topicRows] = await q.query("SELECT t.id, t.name, s.code FROM topics t JOIN subjects s ON s.id = t.subject_id");
    const topicId = (code, name) => topicRows.find((t) => t.code === code && t.name === name).id;

    // -------------------------------------------------------------------- users
    const admins = [
      { name: "Dr. S. Ramya", email: "ramya@macnusneet.in", role: "super_admin", avatar_color: "#0fa89a" },
      { name: "M. Karthikeyan", email: "karthi@macnusneet.in", role: "exam_controller", avatar_color: "#123274" },
      { name: "P. Vasanthi", email: "accounts@macnusneet.in", role: "accounts", avatar_color: "#c98500" },
    ];
    await insert(
      "users",
      admins.map((a) => ({
        ...a,
        password_hash: hash,
        status: "active",
        token_version: 0,
        activated_at: IST("2026-11-01"),
        created_at: IST("2026-11-01"),
        updated_at: now,
      }))
    );

    // Students from public/assets/js/data.js (NEET.students)
    const students = [
      { reg: "NMX26-00142", name: "Aarav Krishnan", email: "aarav.k@gmail.com", mobile: "9843122014", gender: "Male", cat: "OBC-NCL", state: "Tamil Nadu", city: "Erode", batch: "B01", pay: "paid", status: "active", date: "2026-12-08", time: "10:31", amount: 1499,
        extra: { dob: "2008-03-22", father_name: "Krishnan R", mother_name: "Lakshmi Krishnan", address: "14, Perundurai Road, Erode, Tamil Nadu 638011" },
        activated: IST("2026-12-08", "10:50"), assigned: IST("2026-12-09", "10:00") },
      { reg: "NMX26-00141", name: "Diya Ramesh", email: "diya.r@gmail.com", mobile: "9003155621", gender: "Female", cat: "General", state: "Tamil Nadu", city: "Coimbatore", batch: "B01", pay: "paid", status: "active", date: "2026-12-08", amount: 1499 },
      { reg: "NMX26-00140", name: "Mohammed Irfan", email: "irfan.m@yahoo.com", mobile: "9789011234", gender: "Male", cat: "OBC-NCL", state: "Kerala", city: "Palakkad", batch: "B02", pay: "pending", status: "pending", date: "2026-12-07", amount: 1499 },
      { reg: "NMX26-00139", name: "Sneha Venkatesh", email: "sneha.v@gmail.com", mobile: "9994287651", gender: "Female", cat: "SC", state: "Tamil Nadu", city: "Salem", batch: "B02", pay: "paid", status: "active", date: "2026-12-07", amount: 999 },
      { reg: "NMX26-00138", name: "Karthik Subramani", email: "karthik.s@gmail.com", mobile: "9443066120", gender: "Male", cat: "General", state: "Karnataka", city: "Bengaluru", batch: "B01", pay: "paid", status: "active", date: "2026-12-06", amount: 2499 },
      { reg: "NMX26-00137", name: "Ananya Iyer", email: "ananya.i@outlook.com", mobile: "9840033218", gender: "Female", cat: "EWS", state: "Tamil Nadu", city: "Chennai", batch: "B03", pay: "failed", status: "pending", date: "2026-12-06", amount: 1499 },
      { reg: "NMX26-00136", name: "Rahul Prakash", email: "rahul.p@gmail.com", mobile: "9087244190", gender: "Male", cat: "ST", state: "Tamil Nadu", city: "Nilgiris", batch: "B03", pay: "paid", status: "active", date: "2026-12-05", amount: 999 },
      { reg: "NMX26-00135", name: "Fathima Nasreen", email: "fathima.n@gmail.com", mobile: "9566678123", gender: "Female", cat: "OBC-NCL", state: "Tamil Nadu", city: "Tiruppur", batch: "B02", pay: "paid", status: "active", date: "2026-12-05", amount: 1499 },
      { reg: "NMX26-00134", name: "Vikram Selvam", email: "vikram.s@gmail.com", mobile: "9361120987", gender: "Male", cat: "General", state: "Tamil Nadu", city: "Madurai", batch: "B01", pay: "refunded", status: "inactive", date: "2026-12-04", amount: 1499 },
      { reg: "NMX26-00133", name: "Meera Nair", email: "meera.nair@gmail.com", mobile: "9895011876", gender: "Female", cat: "General", state: "Kerala", city: "Kochi", batch: "B03", pay: "paid", status: "active", date: "2026-12-04", amount: 2499 },
      { reg: "NMX26-00132", name: "Harish Kumar", email: "harish.k@gmail.com", mobile: "9003988721", gender: "Male", cat: "SC", state: "Tamil Nadu", city: "Trichy", batch: "B02", pay: "paid", status: "active", date: "2026-12-03", amount: 1499 },
      { reg: "NMX26-00131", name: "Priya Dharshini", email: "priya.d@gmail.com", mobile: "9750433109", gender: "Female", cat: "OBC-NCL", state: "Tamil Nadu", city: "Namakkal", batch: "B01", pay: "pending", status: "pending", date: "2026-12-03", amount: 1499 },
    ];
    const palette = ["#123274", "#0fa89a", "#7c3aed", "#e2445c", "#c98500", "#2456b3", "#16a34a", "#0b2558"];
    const colorFor = (n) => palette[n.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) % palette.length];
    await insert(
      "users",
      students.map((s) => ({
        name: s.name,
        email: s.email,
        password_hash: hash,
        role: "student",
        status: s.status,
        avatar_color: colorFor(s.name),
        token_version: 0,
        activated_at: s.status === "active" ? s.activated || IST(s.date, s.time || "12:30") : null,
        created_at: IST(s.date, s.time || "12:00"),
        updated_at: now,
      }))
    );
    const userId = await idMap("users", "email");

    // ------------------------------------------------------------------ batches
    await insert("batches", [
      { code: "B01", name: "Batch 01", capacity: 250, start_date: "2026-12-14", end_date: "2026-12-14", status: "scheduled", created_at: now, updated_at: now },
      { code: "B02", name: "Batch 02", capacity: 250, start_date: "2026-12-10", end_date: "2026-12-10", status: "scheduled", created_at: now, updated_at: now },
      { code: "B03", name: "Batch 03", capacity: 250, start_date: "2026-11-28", end_date: "2026-11-28", status: "completed", created_at: now, updated_at: now },
      { code: "B04", name: "Batch 04", capacity: 250, start_date: "2027-01-04", end_date: "2027-01-04", status: "draft", created_at: now, updated_at: now },
    ]);
    const batchId = await idMap("batches", "code");

    // -------------------------------------------------------------------- exams
    const instructions =
      "Read all instructions carefully. The examination becomes available only when the administrator starts it. +4 for each correct answer, −1 for each incorrect answer.";
    const exams = [
      { code: "NMX-01", title: "NEET Model Examination 01", syllabus: "Full syllabus (Class XI)" },
      { code: "NMX-02", title: "NEET Model Examination 02", syllabus: "Full syllabus" },
      { code: "NMX-03", title: "NEET Model Examination 03", syllabus: "Full syllabus" },
      { code: "NMX-04", title: "NEET Grand Test — Full Syllabus", syllabus: "Class XI + XII" },
    ];
    await insert(
      "exams",
      exams.map((e) => ({
        ...e,
        instructions,
        duration_minutes: 200,
        positive_marks: 4,
        negative_marks: 1,
        allow_resume: true,
        shuffle_questions: true,
        shuffle_options: true,
        show_explanations: false,
        created_by: userId["ramya@macnusneet.in"],
        created_at: now,
        updated_at: now,
      }))
    );
    const examId = await idMap("exams", "code");
    await insert(
      "exam_subjects",
      Object.values(examId).flatMap((eid) =>
        ["PHY", "CHE", "BOT", "ZOO"].map((code) => ({
          exam_id: eid,
          subject_id: subjectId[code],
          question_count: 45,
          easy_pct: 30,
          medium_pct: 50,
          hard_pct: 20,
          selection_mode: "random",
          created_at: now,
          updated_at: now,
        }))
      )
    );

    // Sessions (exam held for a batch). NMX-02 was shown "LIVE" in the static
    // prototype; a live session needs a running server clock, so it is seeded
    // as scheduled and can be started from Live Exam Control.
    await insert("exam_sessions", [
      { exam_id: examId["NMX-01"], batch_id: batchId.B01, scheduled_date: "2026-12-14", start_time: "14:00", end_time: "17:20", registration_open: true, status: "scheduled", result_status: "not_ready", created_at: now, updated_at: now },
      { exam_id: examId["NMX-02"], batch_id: batchId.B02, scheduled_date: "2026-12-10", start_time: "14:00", end_time: "17:20", registration_open: false, status: "scheduled", result_status: "not_ready", created_at: now, updated_at: now },
      { exam_id: examId["NMX-03"], batch_id: batchId.B03, scheduled_date: "2026-11-28", start_time: "14:00", end_time: "17:20", registration_open: false, status: "ended",
        started_at: IST("2026-11-28", "14:00"), ends_at: IST("2026-11-28", "17:20"), ended_at: IST("2026-11-28", "17:20"),
        result_status: "published", evaluated_at: IST("2026-11-28", "17:21"), approved_at: IST("2026-11-30", "10:00"), approved_by: userId["ramya@macnusneet.in"],
        published_at: IST("2026-11-30", "10:05"), published_by: userId["ramya@macnusneet.in"], created_at: now, updated_at: now },
      { exam_id: examId["NMX-04"], batch_id: batchId.B04, scheduled_date: "2027-01-04", start_time: "10:00", end_time: "13:20", registration_open: false, status: "draft", result_status: "not_ready", created_at: now, updated_at: now },
    ]);
    const [sessionRows] = await q.query("SELECT s.id, e.code FROM exam_sessions s JOIN exams e ON e.id = s.exam_id");
    const sessionId = Object.fromEntries(sessionRows.map((r) => [r.code, r.id]));

    // ----------------------------------------------------------------- students
    await insert(
      "students",
      students.map((s) => ({
        user_id: userId[s.email],
        reg_no: s.reg,
        gender: s.gender,
        category: s.cat,
        nationality: "Indian",
        mobile: s.mobile,
        state: s.state,
        city: s.city,
        dob: null,
        father_name: null,
        mother_name: null,
        address: null,
        ...(s.extra || {}),
        plan_id: planByAmount[s.amount],
        preferred_session_id: sessionId["NMX-01"],
        batch_id: batchId[s.batch],
        batch_assigned_at: s.assigned || IST(s.date, "18:00"),
        payment_status: s.pay,
        registration_status: "submitted",
        created_at: IST(s.date, s.time || "12:00"),
        updated_at: now,
      }))
    );
    const studentId = await idMap("students", "reg_no");
    await q.query("SELECT setval('student_reg_no_seq', 142, true);");

    // ---------------------------------------------------------------- questions
    // NEET.questions from data.js. sub/topic/difficulty/options/answer as given.
    const questions = [
      ["Q-1048", "PHY", "Laws of Motion", "medium", "A block of mass 2 kg rests on a rough inclined plane of inclination 30°. If the coefficient of static friction is 0.7, the frictional force acting on the block is:", ["9.8 N", "11.9 N", "17.0 N", "4.9 N"], 0, "active"],
      ["Q-1047", "PHY", "Current Electricity", "easy", "The SI unit of electrical resistivity is:", ["Ohm", "Ohm-metre", "Ohm per metre", "Siemens"], 1, "active"],
      ["Q-1046", "PHY", "Optics", "hard", "A convex lens of focal length 20 cm is placed in contact with a concave lens of focal length 30 cm. The focal length of the combination is:", ["12 cm", "50 cm", "60 cm", "−60 cm"], 2, "active"],
      ["Q-2031", "CHE", "Chemical Bonding", "medium", "Which of the following molecules has a non-zero dipole moment?", ["CO₂", "BF₃", "NH₃", "CCl₄"], 2, "active"],
      ["Q-2030", "CHE", "Organic Chemistry", "medium", "The IUPAC name of CH₃–CH(OH)–CH₂–CH₃ is:", ["Butan-1-ol", "Butan-2-ol", "2-Methylpropan-1-ol", "Propan-2-ol"], 1, "active"],
      ["Q-2029", "CHE", "Thermodynamics", "hard", "For a spontaneous process at constant temperature and pressure, the change in Gibbs free energy (ΔG) is:", ["Positive", "Zero", "Negative", "Infinite"], 2, "draft"],
      ["Q-3112", "BOT", "Plant Physiology", "easy", "The site of light reaction in photosynthesis is:", ["Stroma", "Thylakoid membrane", "Mitochondrial matrix", "Cytoplasm"], 1, "active"],
      ["Q-3111", "BOT", "Cell Biology", "medium", 'Which of the following organelles is known as the "suicidal bag" of the cell?', ["Ribosome", "Golgi body", "Lysosome", "Peroxisome"], 2, "active"],
      ["Q-3110", "BOT", "Genetics", "hard", "In a dihybrid cross between two heterozygous pea plants, the phenotypic ratio of the F₂ generation is:", ["3 : 1", "1 : 2 : 1", "9 : 3 : 3 : 1", "1 : 1 : 1 : 1"], 2, "active"],
      ["Q-4207", "ZOO", "Human Physiology", "medium", "The pacemaker of the human heart is the:", ["AV node", "SA node", "Bundle of His", "Purkinje fibres"], 1, "active"],
      ["Q-4206", "ZOO", "Human Reproduction", "easy", "Fertilisation in humans normally takes place in the:", ["Uterus", "Cervix", "Ampullary region of fallopian tube", "Ovary"], 2, "active"],
      ["Q-4205", "ZOO", "Animal Kingdom", "medium", "Which of the following animals shows radial symmetry?", ["Earthworm", "Starfish (adult)", "Cockroach", "Frog"], 1, "inactive"],
    ];
    await insert(
      "questions",
      questions.map(([code, sub, topic, diff, text, opts, ans, status]) => ({
        code,
        subject_id: subjectId[sub],
        topic_id: topicId(sub, topic),
        difficulty: diff,
        title: null,
        question_text: text,
        option_a: opts[0],
        option_b: opts[1],
        option_c: opts[2],
        option_d: opts[3],
        correct_option: ans,
        positive_marks: 4,
        negative_marks: 1,
        explanation: null,
        status,
        created_by: userId["karthi@macnusneet.in"],
        created_at: now,
        updated_at: now,
      }))
    );

    // ----------------------------------------------------------------- payments
    // NEET.payments from data.js, plus the failed card attempt shown on
    // student/payments.blade.php for Aarav Krishnan.
    const payments = [
      ["pay_PQx81LmA2bC9", "order_PQx7Za91", "INV-2026-0142", "NMX26-00142", 1499, "UPI", "captured", "2026-12-08", "10:42"],
      ["pay_PQw55KqZ8rT1", "order_PQw4Hd22", "INV-2026-0141", "NMX26-00141", 1499, "Card", "captured", "2026-12-08", "09:15"],
      [null, "order_PQv3Lk10", null, "NMX26-00140", 1499, null, "created", "2026-12-07", "19:51"],
      ["pay_PQu12NbX4yH6", "order_PQu0Mm71", "INV-2026-0139", "NMX26-00139", 999, "UPI", "captured", "2026-12-07", "16:20"],
      ["pay_PQt98JhC7wE3", "order_PQt8Rr45", "INV-2026-0138", "NMX26-00138", 2499, "Netbanking", "captured", "2026-12-06", "18:05"],
      ["pay_PQs44GfV1uK8", "order_PQs3Tt09", null, "NMX26-00137", 1499, "Card", "failed", "2026-12-06", "11:30"],
      ["pay_PQr21DsB6pL2", "order_PQr1Qq63", "INV-2026-0136", "NMX26-00136", 999, "UPI", "captured", "2026-12-05", "14:12"],
      ["pay_PQq07AzN3mJ5", "order_PQq0Ww88", "INV-2026-0135", "NMX26-00135", 1499, "UPI", "captured", "2026-12-05", "10:01"],
      ["pay_PQp66XcM9nG4", "order_PQp5Ee14", "INV-2026-0134", "NMX26-00134", 1499, "Card", "refunded", "2026-12-04", "17:44"],
      ["pay_PQo33VbL2kF7", "order_PQo2Yy52", "INV-2026-0133", "NMX26-00133", 2499, "UPI", "captured", "2026-12-04", "09:28"],
      // The prototype did not show an order ID for this failed attempt.
      ["pay_PQx79KkF0aZ2", "order_PQx79KkF0aZ2", null, "NMX26-00142", 1499, "Card", "failed", "2026-12-08", "10:36"],
    ];
    const planName = { 999: "Single Model Exam", 1499: "Model Exam Series (3 exams)", 2499: "Complete + Grand Test" };
    await insert(
      "payments",
      payments.map(([txn, order, inv, reg, amt, method, status, date, time]) => {
        const g = gst(amt);
        const at = IST(date, time);
        return {
          student_id: studentId[reg],
          plan_id: planByAmount[amt],
          description: planName[amt],
          order_id: order,
          payment_id: txn,
          invoice_no: inv,
          amount: amt,
          taxable_amount: g.taxable,
          cgst: g.cgst,
          sgst: g.sgst,
          currency: "INR",
          method,
          status,
          gateway: "razorpay",
          mode: "test",
          signature_verified: status === "captured" || status === "refunded",
          failure_reason: status === "failed" ? "Card declined by bank" : null,
          paid_at: status === "captured" || status === "refunded" ? at : null,
          refund_amount: status === "refunded" ? amt : null,
          created_at: at,
          updated_at: at,
        };
      })
    );
    await q.query("SELECT setval('invoice_no_seq', 142, true);");

    // ------------------------------------------------------------------ results
    // NEET.results (Model Exam 03 · Batch 03). Percentile uses the formula the
    // prototype's scorecard figures follow: 100 × (batch_total − rank + 1) / batch_total.
    const results = [
      [1, "NMX26-00133", "General", 148, 156, 330, 634, 178, 163, 15],
      [2, "NMX26-00136", "ST", 132, 149, 322, 603, 176, 157, 19],
      [3, "NMX26-00142", "OBC-NCL", 121, 140, 318, 579, 176, 151, 25],
      [4, "NMX26-00135", "OBC-NCL", 118, 131, 305, 554, 171, 145, 26],
      [5, "NMX26-00139", "SC", 97, 128, 296, 521, 169, 138, 31],
      [6, "NMX26-00138", "General", 104, 112, 281, 497, 166, 132, 34],
      [7, "NMX26-00132", "SC", 85, 101, 268, 454, 161, 121, 40],
      [8, "NMX26-00141", "General", 72, 96, 252, 420, 158, 114, 44],
    ];
    const BATCH_TOTAL = 121;
    const OVERALL_TOTAL = 449;
    await insert(
      "results",
      results.map(([rank, reg, cat, phy, chem, bio, total, attempted, correct, wrong], i) => {
        const isAarav = reg === "NMX26-00142";
        const subjects = isAarav
          ? {
              // Full breakdown from pages/scorecard.blade.php & student/results.blade.php
              PHY: { score: 121, max: 180, attempted: 44, correct: 33, incorrect: 11, unattempted: 1, percentile: 94.214876 },
              CHE: { score: 140, max: 180, attempted: 45, correct: 37, incorrect: 8, unattempted: 0, percentile: 95.8677686 },
              BOT: { score: 161, max: 180, attempted: 44, correct: 41, incorrect: 3, unattempted: 1 },
              ZOO: { score: 157, max: 180, attempted: 43, correct: 40, incorrect: 3, unattempted: 2 },
              BIO: { score: 318, max: 360, percentile: 97.5206611 },
            }
          : {
              PHY: { score: phy, max: 180 },
              CHE: { score: chem, max: 180 },
              BIO: { score: bio, max: 360 },
            };
        const suffix = reg.slice(-6).replace("-", "0");
        return {
          session_id: sessionId["NMX-03"],
          exam_id: examId["NMX-03"],
          student_id: studentId[reg],
          attempt_id: null,
          roll_no: `2603B03${reg.slice(-3)}`,
          scorecard_no: `SC-NMX03-B03-${suffix}`,
          verify_hash: isAarav ? "7C1E9A4B0F2D83E65A19C7D2B4F80E31" : null,
          total_score: total,
          max_score: 720,
          attempted,
          correct,
          incorrect: wrong,
          unattempted: 180 - attempted,
          accuracy: money((correct / attempted) * 100),
          percentage: money((total / 720) * 100),
          percentile: Number(((100 * (BATCH_TOTAL - rank + 1)) / BATCH_TOTAL).toFixed(7)),
          subject_scores: JSON.stringify(subjects),
          overall_rank: rank,
          overall_total: OVERALL_TOTAL,
          batch_rank: rank,
          batch_total: BATCH_TOTAL,
          category: cat,
          category_rank: isAarav ? 1 : null,
          qualified: true,
          scorecard_generated_at: IST("2026-11-30", "10:05"),
          downloads: (i * 3 + 2) % 9,
          created_at: IST("2026-11-28", "17:21"),
          updated_at: IST("2026-11-30", "10:05"),
        };
      })
    );

    // ------------------------------------------------------------ notifications
    const aarav = userId["aarav.k@gmail.com"];
    const ramya = userId["ramya@macnusneet.in"];
    const n = (user, type, icon, tone, title, message, at, unread, link = null) => ({
      user_id: user, type, icon, tone, title, message, link,
      read_at: unread ? null : at, created_at: at, updated_at: at,
    });
    await insert("notifications", [
      // student/notifications.blade.php
      n(aarav, "exam.started", "radio", "rose", "Examination started", "NEET Model Examination 02 is now LIVE for Batch 02. Go to Live Exam to begin.", IST("2026-12-10", "14:00"), true),
      n(aarav, "exam.scheduled", "calendar", "teal", "Examination scheduled", "NEET Model Examination 04 is scheduled for 21 Dec 2026 at 2:00 PM.", IST("2026-12-10", "12:45"), true),
      n(aarav, "batch.assigned", "users", "navy", "Batch assigned", "You have been assigned to Batch 02 for the Model Examination series.", IST("2026-12-09", "10:00"), true),
      n(aarav, "payment.success", "circle-check", "green", "Payment successful", "₹1,499 received. Invoice INV-2026-0142 has been emailed to you.", IST("2026-12-08", "10:42"), false),
      n(aarav, "registration.success", "user-check", "navy", "Registration successful", "Welcome! Your registration number is NMX26-00142.", IST("2026-12-08", "10:31"), false),
      n(aarav, "result.published", "trophy", "violet", "Result published", "The result of NEET Model Examination 03 is published. Download your scorecard.", IST("2026-11-30", "10:05"), false),
      n(aarav, "exam.completed", "flag", "gold", "Examination completed", "NEET Model Examination 03 has ended. Your answers were submitted.", IST("2026-11-28", "17:20"), false),
      n(aarav, "exam.stopped", "octagon-x", "rose", "Examination stopped", "The administrator paused Model Exam 03 for 5 minutes. Your answers were saved.", IST("2026-11-28", "15:10"), false),
      // admin/notifications.blade.php (admin alerts)
      n(ramya, "registration.new", "user-plus", "navy", "New student registration", "Aarav Krishnan (NMX26-00142) registered", IST("2026-12-08", "10:31"), true),
      n(ramya, "payment.success", "credit-card", "green", "Successful payment", "₹1,499 from Diya Ramesh — pay_PQw55KqZ8rT1", IST("2026-12-08", "09:15"), true),
      n(ramya, "payment.failed", "octagon-x", "rose", "Failed payment", "Ananya Iyer — card declined by bank", IST("2026-12-06", "11:30"), true),
      n(ramya, "exam.activity", "radio", "rose", "Examination activity", "Model Exam 02 started for Batch 02 by Dr. S. Ramya", IST("2026-12-10", "14:00"), false),
      n(ramya, "exam.submission", "send", "teal", "Examination submission", "6 students submitted Model Exam 02", IST("2026-12-10", "15:00"), false),
      n(ramya, "result.published", "megaphone", "violet", "Result publication status", "Model Exam 03 result published; 121 emails delivered", IST("2026-11-30", "10:05"), false),
      n(ramya, "exam.connection", "wifi-off", "gold", "Connection issue", "2 students in Batch 02 are reconnecting", IST("2026-12-10", "14:57"), false),
    ]);

    // ---------------------------------------------------------- email templates
    const tpl = (key, name, subject, body) => ({ key, name, subject, body, is_active: true, created_at: now, updated_at: now });
    await insert("email_templates", [
      tpl("registration.success", "Registration successful", "Welcome to Testify NEET Model Examination, {{name}}",
        "Dear {{name}},\n\nThank you for registering for the NEET Model Examination series.\nRegistration No.: {{reg_no}}\n\nPay the examination fee to confirm your seat.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("payment.success", "Payment confirmation", "Payment received: {{invoice_no}}",
        "Dear {{name}},\n\nWe have received your payment of {{amount}} for the NEET Model Examination series.\nRegistration No.: {{reg_no}}\nTransaction ID: {{txn_id}}\n\nYour invoice is attached as a PDF.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("payment.failed", "Payment failed", "Payment failed for {{reg_no}}",
        "Dear {{name}},\n\nYour payment of {{amount}} could not be completed. No amount was deducted. Please log in and try again.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("account.activate", "Account activation", "Activate your account and set your password",
        "Dear {{name}},\n\nYour seat is confirmed. Set your password using the secure link below. The link expires in 24 hours.\n\n{{link}}\n\nRegistration No.: {{reg_no}}\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("exam.scheduled", "Examination scheduled", "{{exam_title}} scheduled on {{date}}",
        "Dear {{name}},\n\n{{exam_title}} is scheduled on {{date}}. Read the instructions on your dashboard before the examination.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("exam.started", "Examination started", "{{exam_title}} is now LIVE",
        "Dear {{name}},\n\n{{exam_title}} is now live for your batch. Log in to your dashboard to start.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("result.published", "Result published", "Your result for {{exam_title}} is out",
        "Dear {{name}},\n\nThe result of {{exam_title}} has been published. Log in to view your result and download your scorecard.\n\nRegards,\nExamination Cell, Testify NEET Academy"),
      tpl("password.reset", "Password reset", "Reset your password",
        "Dear {{name}},\n\nUse the link below to reset your password. The link expires in 1 hour. If you did not ask for this, ignore this email.\n\n{{link}}\n\nRegards,\nExamination Cell, Testify NEET Academy"),
    ]);

    // --------------------------------------------------------------- email logs
    await insert("email_logs", [
      { recipient: "aarav.k@gmail.com", template_key: "payment.success", template_name: "Payment confirmation", subject: "Payment received: INV-2026-0142", status: "delivered", sent_at: IST("2026-12-08", "10:42"), created_at: IST("2026-12-08", "10:42"), updated_at: now },
      { recipient: "aarav.k@gmail.com", template_key: "account.activate", template_name: "Account activation", subject: "Activate your account and set your password", status: "opened", sent_at: IST("2026-12-08", "10:42"), created_at: IST("2026-12-08", "10:42"), updated_at: now },
      { recipient: "diya.r@gmail.com", template_key: "payment.success", template_name: "Payment confirmation", subject: "Payment received: INV-2026-0141", status: "delivered", sent_at: IST("2026-12-08", "09:15"), created_at: IST("2026-12-08", "09:15"), updated_at: now },
      { recipient: "ananya.i@outlook.com", template_key: "payment.failed", template_name: "Payment failed", subject: "Payment failed for NMX26-00137", status: "bounced", sent_at: IST("2026-12-06", "11:31"), created_at: IST("2026-12-06", "11:31"), updated_at: now },
    ]);
  },

  async down(queryInterface) {
    const tables = [
      "email_logs", "email_templates", "notifications", "results", "attempt_answers", "exam_attempts",
      "payments", "questions", "students", "exam_sessions", "exam_questions", "exam_subjects", "exams",
      "batches", "topics", "subjects", "account_tokens", "users", "plans", "settings", "audit_logs",
      "contact_messages",
    ];
    for (const t of tables) await queryInterface.sequelize.query(`DELETE FROM ${t};`);
    await queryInterface.sequelize.query("SELECT setval('student_reg_no_seq', 1, false);");
    await queryInterface.sequelize.query("SELECT setval('invoice_no_seq', 1, false);");
  },
};
