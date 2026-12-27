import "server-only";
import { getSequelize } from "@/config/database";
import { AttemptAnswer, ExamAttempt, Result, initAttemptModels } from "./attempt";
import { Plan, Question, QuestionImage, QuestionPdf, Subject, Topic, initCatalogModels } from "./catalog";
import {
  AuditLog,
  ContactMessage,
  EmailLog,
  EmailTemplate,
  Notification,
  Setting,
  initCommunicationModels,
} from "./communication";
import { Batch, Exam, ExamQuestion, ExamSession, ExamSubject, SessionStudent, initExamModels } from "./exam";
import { Payment, initPaymentModel } from "./payment";
import { Student, initStudentModel } from "./student";
import { AccountToken, User, initUserModels } from "./user";

function associate() {
  // Users & students (one-to-one)
  User.hasOne(Student, { foreignKey: "userId", as: "student" });
  Student.belongsTo(User, { foreignKey: "userId", as: "user" });
  User.hasMany(AccountToken, { foreignKey: "userId", as: "tokens" });
  AccountToken.belongsTo(User, { foreignKey: "userId", as: "user" });
  User.hasMany(Notification, { foreignKey: "userId", as: "notifications" });
  Notification.belongsTo(User, { foreignKey: "userId", as: "user" });

  // Question bank (one-to-many)
  Subject.hasMany(Topic, { foreignKey: "subjectId", as: "topics" });
  Topic.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });
  Subject.hasMany(Question, { foreignKey: "subjectId", as: "questions" });
  Question.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });
  Topic.hasMany(Question, { foreignKey: "topicId", as: "questions" });
  Question.belongsTo(Topic, { foreignKey: "topicId", as: "topic" });

  // Plans & batches
  Plan.hasMany(Student, { foreignKey: "planId", as: "students" });
  Student.belongsTo(Plan, { foreignKey: "planId", as: "plan" });
  Batch.hasMany(Student, { foreignKey: "batchId", as: "students" });
  Student.belongsTo(Batch, { foreignKey: "batchId", as: "batch" });

  // Exams <-> batches (many-to-many through exam sessions)
  Exam.hasMany(ExamSession, { foreignKey: "examId", as: "sessions" });
  ExamSession.belongsTo(Exam, { foreignKey: "examId", as: "exam" });
  Batch.hasMany(ExamSession, { foreignKey: "batchId", as: "sessions" });
  ExamSession.belongsTo(Batch, { foreignKey: "batchId", as: "batch" });
  Exam.belongsToMany(Batch, { through: ExamSession, foreignKey: "examId", otherKey: "batchId", as: "batches" });
  Batch.belongsToMany(Exam, { through: ExamSession, foreignKey: "batchId", otherKey: "examId", as: "exams" });
  Student.belongsTo(ExamSession, { foreignKey: "preferredSessionId", as: "preferredSession" });

  // Exam configuration and question paper (many-to-many through exam_questions)
  Exam.hasMany(ExamSubject, { foreignKey: "examId", as: "subjects" });
  ExamSubject.belongsTo(Exam, { foreignKey: "examId", as: "exam" });
  ExamSubject.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });
  Exam.hasMany(ExamQuestion, { foreignKey: "examId", as: "questions" });
  ExamQuestion.belongsTo(Exam, { foreignKey: "examId", as: "exam" });
  ExamQuestion.belongsTo(Question, { foreignKey: "questionId", as: "question" });
  ExamQuestion.belongsTo(Subject, { foreignKey: "subjectId", as: "subject" });
  Exam.belongsToMany(Question, { through: ExamQuestion, foreignKey: "examId", otherKey: "questionId", as: "paper" });
  Question.belongsToMany(Exam, { through: ExamQuestion, foreignKey: "questionId", otherKey: "examId", as: "exams" });

  // Attempts & answers
  ExamSession.hasMany(ExamAttempt, { foreignKey: "sessionId", as: "attempts" });
  ExamAttempt.belongsTo(ExamSession, { foreignKey: "sessionId", as: "session" });
  Student.hasMany(ExamAttempt, { foreignKey: "studentId", as: "attempts" });
  ExamAttempt.belongsTo(Student, { foreignKey: "studentId", as: "student" });
  ExamAttempt.hasMany(AttemptAnswer, { foreignKey: "attemptId", as: "answers" });
  AttemptAnswer.belongsTo(ExamAttempt, { foreignKey: "attemptId", as: "attempt" });
  AttemptAnswer.belongsTo(Question, { foreignKey: "questionId", as: "question" });

  // Results
  ExamSession.hasMany(Result, { foreignKey: "sessionId", as: "results" });
  Result.belongsTo(ExamSession, { foreignKey: "sessionId", as: "session" });
  Exam.hasMany(Result, { foreignKey: "examId", as: "results" });
  Result.belongsTo(Exam, { foreignKey: "examId", as: "exam" });
  Student.hasMany(Result, { foreignKey: "studentId", as: "results" });
  Result.belongsTo(Student, { foreignKey: "studentId", as: "student" });
  Result.belongsTo(ExamAttempt, { foreignKey: "attemptId", as: "attempt" });

  // Payments
  Student.hasMany(Payment, { foreignKey: "studentId", as: "payments" });
  Payment.belongsTo(Student, { foreignKey: "studentId", as: "student" });
  Payment.belongsTo(Plan, { foreignKey: "planId", as: "plan" });
}

/**
 * Initialise every model and association once per module instance. The check
 * is on the class itself (not a global flag) because a dev hot reload creates
 * fresh, uninitialised model classes.
 */
export function db() {
  const sequelize = getSequelize();
  if (!User.sequelize) {
    initUserModels(sequelize);
    initCatalogModels(sequelize);
    initExamModels(sequelize);
    initStudentModel(sequelize);
    initAttemptModels(sequelize);
    initPaymentModel(sequelize);
    initCommunicationModels(sequelize);
    associate();
  }
  return {
    sequelize,
    User,
    AccountToken,
    Plan,
    Subject,
    Topic,
    Question,
    QuestionPdf,
    QuestionImage,
    SessionStudent,
    Batch,
    Exam,
    ExamSubject,
    ExamQuestion,
    ExamSession,
    Student,
    ExamAttempt,
    AttemptAnswer,
    Result,
    Payment,
    Notification,
    EmailTemplate,
    EmailLog,
    Setting,
    AuditLog,
    ContactMessage,
  };
}

export {
  AccountToken,
  AttemptAnswer,
  AuditLog,
  Batch,
  ContactMessage,
  EmailLog,
  EmailTemplate,
  Exam,
  ExamAttempt,
  ExamQuestion,
  ExamSession,
  ExamSubject,
  Notification,
  Payment,
  Plan,
  Question,
  QuestionImage,
  QuestionPdf,
  Result,
  SessionStudent,
  Setting,
  Student,
  Subject,
  Topic,
  User,
};
