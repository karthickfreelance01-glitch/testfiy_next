"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useSubmit } from "@/components/password-form";
import { Field, FilePicker, Input, Modal, Select, Spinner, Textarea } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import type { AdminOptions } from "@/hooks/use-options";
import { formBody, http } from "@/lib/client";

export interface Question {
  id: number;
  code: string;
  subject: { id: number; code: string; name: string; shortName: string } | null;
  subjectId: number;
  topic: { id: number; name: string } | null;
  topicId: number;
  difficulty: string;
  title: string;
  questionText: string;
  imageUrl: string | null;
  options: string[];
  correctOption: number;
  explanation: string | null;
  positiveMarks: number;
  negativeMarks: number;
  status: string;
}

export interface LibraryImage {
  id: number;
  name: string;
  path: string;
  size: number;
  url: string;
  usedIn: number;
  createdAt: string;
}

export const KEYS = "ABCD";
const IMAGE_MAX = 1024 * 1024;

function blank(options: AdminOptions) {
  const s = options.subjects[0];
  return {
    subjectId: s ? String(s.id) : "",
    topicId: s?.topics[0] ? String(s.topics[0].id) : "",
    difficulty: "medium",
    status: "active",
    title: "",
    questionText: "",
    options: ["", "", "", ""],
    correctOption: 0,
    positiveMarks: "4",
    negativeMarks: "1",
    explanation: "",
  };
}

/** The add / edit question form: in a dialog from the bank, or as the "Add Questions" page (inline). */
export function QuestionForm({ question, options, onClose, onSaved, inline }: { question: Question | null; options: AdminOptions; onClose: () => void; onSaved: (again: boolean) => void; inline?: boolean }) {
  const [f, setF] = useState(() =>
    question
      ? {
          subjectId: String(question.subjectId),
          topicId: String(question.topicId),
          difficulty: question.difficulty,
          status: question.status === "archived" ? "inactive" : question.status,
          title: question.title,
          questionText: question.questionText,
          options: [...question.options],
          correctOption: question.correctOption,
          positiveMarks: String(question.positiveMarks),
          negativeMarks: String(question.negativeMarks),
          explanation: question.explanation ?? "",
        }
      : blank(options)
  );
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string>();
  const [removeImage, setRemoveImage] = useState(false);
  const { errors, saving, submit } = useSubmit();
  const [again, setAgain] = useState(false);
  const [libraryPath, setLibraryPath] = useState("");
  const library = useApi<LibraryImage[]>("/api/admin/question-images");
  const picked = library.data?.find((x) => x.path === libraryPath);
  const subject = options.subjects.find((s) => String(s.id) === f.subjectId);
  const previewUrl = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  const currentImage = previewUrl ?? picked?.url ?? (!removeImage ? question?.imageUrl : null);

  const save = async (e: FormEvent, addAnother = false) => {
    e.preventDefault();
    setAgain(addAnother);
    const data = {
      subjectId: Number(f.subjectId),
      topicId: Number(f.topicId),
      difficulty: f.difficulty,
      status: f.status,
      title: f.title,
      questionText: f.questionText,
      options: f.options,
      correctOption: f.correctOption,
      positiveMarks: Number(f.positiveMarks),
      negativeMarks: Number(f.negativeMarks),
      explanation: f.explanation || null,
      imagePath: image ? null : libraryPath || null,
    };
    const body = formBody(data, { image }, removeImage && !image && !libraryPath ? { removeImage: "1" } : {});
    const r = await submit(() => (question ? http.put(`/api/admin/questions/${question.id}`, body) : http.post("/api/admin/questions", body)), addAnother ? "Saved. Add the next question." : "Question saved to the question bank");
    if (r) {
      if (addAnother) {
        setF({ ...blank(options), subjectId: f.subjectId, topicId: f.topicId, difficulty: f.difficulty, status: f.status });
        setImage(null);
        setLibraryPath("");
      }
      onSaved(addAnother);
    }
  };
  const optErr = (i: number) => errors[`options.${i}`] ?? (i === 0 ? errors.options : undefined);

  const buttons = (
    <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {inline ? "Back to Question Bank" : "Cancel"}
          </button>
          {!question && (
            <button type="button" className="btn btn-light-navy" disabled={saving} onClick={(e) => void save(e, true)}>
              {saving && again && <Spinner />} Save &amp; add another
            </button>
          )}
          <button type="submit" form="q-form" className="btn btn-navy" disabled={saving}>
            {saving && !again && <Spinner />} Save question
          </button>
    </>
  );
  const fields = (
    <>
      <form id="q-form" onSubmit={(e) => void save(e)} noValidate className="grid md:grid-cols-12 gap-4">
        <Field label="Subject" required error={errors.subjectId} className="md:col-span-3">
          <Select
            value={f.subjectId}
            onChange={(e) => {
              const s = options.subjects.find((x) => String(x.id) === e.target.value);
              setF({ ...f, subjectId: e.target.value, topicId: s?.topics[0] ? String(s.topics[0].id) : "" });
            }}
          >
            {options.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Topic" required error={errors.topicId} className="md:col-span-3">
          <Select value={f.topicId} invalid={!!errors.topicId} onChange={(e) => setF({ ...f, topicId: e.target.value })}>
            {!subject?.topics.length && <option value="">No topics — add one under Question Categories</option>}
            {subject?.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (Class {t.classLevel})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty" className="md:col-span-3">
          <Select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
        <Field label="Status" className="md:col-span-3">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Field>
        <Field label="Question title" required error={errors.title} className="md:col-span-12">
          <Input value={f.title} maxLength={200} invalid={!!errors.title} placeholder="Short title for search, e.g. Friction on inclined plane" onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Question description" required error={errors.questionText} className="md:col-span-8">
          <Textarea rows={6} value={f.questionText} maxLength={5000} invalid={!!errors.questionText} placeholder="Full question text…" onChange={(e) => setF({ ...f, questionText: e.target.value })} />
        </Field>
        <Field label="Question image" error={imageError} className="md:col-span-4">
          <FilePicker
            accept="image/jpeg,image/png"
            maxBytes={IMAGE_MAX}
            label={currentImage ? "Replace diagram" : "Upload diagram"}
            hint="PNG/JPG up to 1 MB"
            // eslint-disable-next-line @next/next/no-img-element
            preview={currentImage ? <img src={currentImage} alt="" className="max-h-28 mx-auto rounded-lg" /> : undefined}
            onFile={(file, err) => {
              setImageError(err);
              if (file) {
                setImage(file);
                setLibraryPath("");
                setRemoveImage(false);
              }
            }}
          />
          {currentImage && (
            <button
              type="button"
              className="btn btn-link btn-sm text-rose mt-1"
              onClick={() => {
                setImage(null);
                setLibraryPath("");
                setRemoveImage(true);
              }}
            >
              Remove image
            </button>
          )}
          {!!library.data?.length && (
            <Select
              className="form-select-sm mt-2"
              aria-label="Choose from Question Images"
              value={libraryPath}
              onChange={(e) => {
                setLibraryPath(e.target.value);
                setImage(null);
              }}
            >
              <option value="">Or choose from Question Images</option>
              {library.data.map((x) => (
                <option key={x.id} value={x.path}>
                  {x.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {f.options.map((o, i) => (
          <Field key={i} label={`Option ${KEYS[i]}`} required error={optErr(i)} className="md:col-span-6">
            <div className="input-group">
              <span className="input-group-text">
                <input type="radio" name="correct" className="form-check-input !mt-0" checked={f.correctOption === i} onChange={() => setF({ ...f, correctOption: i })} aria-label={`Option ${KEYS[i]} is correct`} />
              </span>
              <Input value={o} maxLength={1000} invalid={!!optErr(i)} onChange={(e) => setF({ ...f, options: f.options.map((x, k) => (k === i ? e.target.value : x)) })} />
            </div>
          </Field>
        ))}
        <p className="md:col-span-12 text-sm text-ink-3">Select the radio button next to the correct answer (currently {KEYS[f.correctOption]}).</p>
        <Field label="Positive marks" error={errors.positiveMarks} className="md:col-span-3">
          <Input type="number" min={0} step="0.5" value={f.positiveMarks} onChange={(e) => setF({ ...f, positiveMarks: e.target.value })} />
        </Field>
        <Field label="Negative marks" error={errors.negativeMarks} className="md:col-span-3">
          <Input type="number" min={0} step="0.5" value={f.negativeMarks} onChange={(e) => setF({ ...f, negativeMarks: e.target.value })} />
        </Field>
        <Field label="Explanation" error={errors.explanation} className="md:col-span-12">
          <Textarea rows={3} value={f.explanation} maxLength={5000} placeholder="Shown to students after the result is published" onChange={(e) => setF({ ...f, explanation: e.target.value })} />
        </Field>
      </form>
    </>
  );
  const title = question ? `Edit question ${question.code}` : "Add question";

  return inline ? (
    <div className="card-x">
      <div className="card-x-body">{fields}</div>
      <div className="card-x-body border-t border-line flex flex-wrap justify-end gap-2">{buttons}</div>
    </div>
  ) : (
    <Modal open onClose={onClose} size="xl" title={title} footer={buttons}>
      {fields}
    </Modal>
  );
}
