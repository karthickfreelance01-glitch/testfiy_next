"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { NamedIcon } from "@/components/icon";
import { useSubmit } from "@/components/password-form";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { useConfirm, useToast } from "@/components/providers";
import { Async, Field, Input, Modal, PageHead, Pill, Select, Spinner, Switch, type Tone } from "@/components/ui";

interface Topic {
  id: number;
  name: string;
  classLevel: "XI" | "XII";
  isActive: boolean;
  questionCount: number;
}
interface Subject {
  id: number;
  code: string;
  name: string;
  shortName: string;
  icon: string | null;
  tone: string | null;
  topics: Topic[];
}
type Editing = { subjectId: number; topic: Topic | null };

export default function CategoriesView() {
  const state = useApi<Subject[]>("/api/admin/subjects");
  const [editing, setEditing] = useState<Editing | null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const remove = async (t: Topic) => {
    const ok = await confirm({
      title: "Delete topic?",
      message: t.questionCount ? `"${t.name}" has ${t.questionCount} question(s). Move or delete them first, or mark the topic inactive.` : `"${t.name}" will be removed.`,
      confirmText: "Delete topic",
      tone: "rose",
    });
    if (!ok) return;
    try {
      await http.del(`/api/admin/topics/${t.id}`);
      toast.success("Topic deleted", t.name);
      void state.reload();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  };

  return (
    <AppShell panel="admin" title="Question Categories">
      <PageHead
        title="Subjects & topics"
        sub="Organise the question bank by subject and topic. Examinations use these to pick questions."
        actions={
          <button type="button" className="btn btn-navy" disabled={!state.data?.length} onClick={() => setEditing({ subjectId: state.data![0].id, topic: null })}>
            <Plus /> Add topic
          </button>
        }
      />
      <Async state={state}>
        {(subjects) => (
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
            {subjects.map((s) => (
              <div key={s.id} className="card-x h-full">
                <div className="card-x-head">
                  <div className="flex gap-2 items-center">
                    <span className={`ico ico-${(s.tone as Tone) ?? "navy"} !w-[38px] !h-[38px]`}>
                      <NamedIcon name={s.icon} />
                    </span>
                    <div>
                      <h6>{s.name}</h6>
                      <small className="text-ink-3">
                        {s.topics.length} topics · {s.topics.reduce((n, t) => n + t.questionCount, 0)} Qs
                      </small>
                    </div>
                  </div>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" title={`Add topic to ${s.name}`} onClick={() => setEditing({ subjectId: s.id, topic: null })}>
                    <Plus />
                  </button>
                </div>
                <div className="card-x-body !pt-1">
                  {s.topics.length === 0 ? (
                    <p className="text-sm text-ink-3 py-2">No topics yet.</p>
                  ) : (
                    <ul>
                      {s.topics.map((t) => (
                        <li key={t.id} className="flex justify-between items-center gap-2 py-2 border-b border-line last:border-0">
                          <span className={`text-sm ${t.isActive ? "" : "text-ink-3 line-through"}`}>
                            {t.name} <small className="text-ink-3">· {t.classLevel}</small>
                          </span>
                          <span className="flex gap-1 items-center shrink-0">
                            <Pill tone="gray">{t.questionCount} Qs</Pill>
                            <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Edit topic" onClick={() => setEditing({ subjectId: s.id, topic: t })}>
                              <Pencil />
                            </button>
                            <button type="button" className="btn btn-ghost btn-icon btn-sm text-rose" title="Delete topic" onClick={() => void remove(t)}>
                              <Trash2 />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Async>
      {editing && state.data && (
        <TopicForm
          subjects={state.data}
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void state.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function TopicForm({ subjects, editing, onClose, onSaved }: { subjects: Subject[]; editing: Editing; onClose: () => void; onSaved: () => void }) {
  const t = editing.topic;
  const [f, setF] = useState({ subjectId: String(editing.subjectId), name: t?.name ?? "", classLevel: t?.classLevel ?? "XI", isActive: t?.isActive ?? true });
  const { errors, saving, submit } = useSubmit();
  const save = async () => {
    const body = { ...f, subjectId: Number(f.subjectId) };
    const r = await submit(() => (t ? http.put(`/api/admin/topics/${t.id}`, body) : http.post("/api/admin/topics", body)), "Topic saved");
    if (r) onSaved();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t ? "Edit topic" : "Add topic"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void save()}>
            {saving && <Spinner />} Save
          </button>
        </>
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Subject" error={errors.subjectId}>
          <Select value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Topic name" required error={errors.name}>
          <Input value={f.name} maxLength={120} invalid={!!errors.name} autoFocus onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Class" error={errors.classLevel}>
          <Select value={f.classLevel} onChange={(e) => setF({ ...f, classLevel: e.target.value as "XI" | "XII" })}>
            <option value="XI">Class XI</option>
            <option value="XII">Class XII</option>
          </Select>
        </Field>
        <Switch checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Active" />
      </form>
    </Modal>
  );
}
