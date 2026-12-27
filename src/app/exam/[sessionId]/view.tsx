"use client";

import { BookmarkPlus, ChevronLeft, ChevronRight, CircleCheck, CloudAlert, CloudCheck, Eraser, Info, OctagonX, Send, ShieldCheck, Stethoscope, Timer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError, http } from "@/lib/client";
import { hms } from "@/lib/format";
import { useToast } from "@/components/providers";
import { Avatar, Check, ErrorState, LoadingBlock, Modal, Pill, Spinner } from "@/components/ui";

interface Question {
  id: number;
  number: number;
  subjectId: number;
  text: string;
  imageUrl: string | null;
  options: string[];
  selected: number | null;
  markedForReview: boolean;
  visited: boolean;
}
interface ExamState {
  sessionStatus: string;
  remainingSeconds: number;
  stoppedAt: string | null;
  attemptStatus: string | null;
  submissionCode: string | null;
  tabSwitches: number;
  serverTime: string;
}
interface Paper {
  sessionId: number;
  exam: { title: string; code: string; durationMinutes: number; positiveMarks: number; negativeMarks: number; totalQuestions: number; totalMarks: number };
  batch: { code: string; name: string };
  candidate: { name: string; regNo: string; rollNo: string; photoUrl: string | null; avatarColor: string | null };
  sections: { subjectId: number; code: string; name: string; from: number; to: number }[];
  questions: Question[];
  state: ExamState;
  rules: { maxTabSwitchWarnings: number; autoSave: boolean };
}
interface Summary {
  status: string;
  submissionCode: string | null;
  submittedAt: string | null;
  answered: number;
  review: number;
  unanswered: number;
  bySubject: { subject: string; total: number; answered: number; review: number; unanswered: number }[];
}
type Pending = { questionId: number; selected?: number | null; markedForReview?: boolean };
type SaveStatus = "idle" | "saving" | "saved" | "error";

const POLL_MS = 5000;
const KEYS = "ABCD";
const isDone = (s: string | null) => s === "submitted" || s === "auto_submitted";

function statusClass(q: Question) {
  if (q.selected !== null && q.markedForReview) return "st-ansrev";
  if (q.markedForReview) return "st-rev";
  if (q.selected !== null) return "st-ans";
  if (q.visited) return "st-skip";
  return "";
}

export default function ExamHall() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const toast = useToast();
  const base = `/api/exam/${sessionId}`;

  const [paper, setPaper] = useState<Paper | null>(null);
  const [loadError, setLoadError] = useState<ApiClientError | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [cur, setCur] = useState(0);
  const [exam, setExam] = useState<ExamState | null>(null);
  const [clock, setClock] = useState<{ seconds: number; at: number }>({ seconds: 0, at: 0 });
  const [left, setLeft] = useState(0);
  const [save, setSave] = useState<{ status: SaveStatus; at: Date | null }>({ status: "idle", at: null });
  const [offline, setOffline] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);

  const pending = useRef<Map<number, Pending>>(new Map());
  const flushing = useRef(false);
  const offlineRef = useRef(false);
  const warnedLow = useRef(false);
  const finishing = useRef(false);

  const stopped = exam?.sessionStatus === "stopped";
  const done = !!summary || isDone(exam?.attemptStatus ?? null);
  const locked = !exam || stopped || done || exam.sessionStatus !== "live" || left <= 0;

  // ------------------------------------------------------------ server state
  const applyState = useCallback((s: ExamState) => {
    setExam(s);
    setClock({ seconds: s.remainingSeconds, at: Date.now() });
    setLeft(s.remainingSeconds);
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await http.get<Summary>(`${base}/summary`));
    } catch {
      /* the overlay still shows from the attempt status */
    }
  }, [base]);

  const setNetwork = useCallback(
    (down: boolean) => {
      if (offlineRef.current === down) return;
      offlineRef.current = down;
      setOffline(down);
      if (!down) {
        toast.success("Back online", "Your answers are synced with the server.");
        void http.post(`${base}/event`, { type: "reconnect" }).catch(() => {});
      }
    },
    [base, toast]
  );

  const poll = useCallback(async () => {
    try {
      const s = await http.get<ExamState>(`${base}/state`);
      setNetwork(false);
      applyState(s);
      return s;
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 0) setNetwork(true);
      return null;
    }
  }, [base, applyState, setNetwork]);

  // ------------------------------------------------------------ initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let p: Paper;
        try {
          p = await http.get<Paper>(`${base}/paper`);
        } catch (e) {
          // Opened directly (bookmark / refresh before entering): enter, then load.
          if (e instanceof ApiClientError && e.status === 409) {
            await http.post(`${base}/enter`);
            p = await http.get<Paper>(`${base}/paper`);
          } else throw e;
        }
        if (cancelled) return;
        setPaper(p);
        setQuestions(p.questions);
        const firstOpen = p.questions.findIndex((q) => !q.visited);
        setCur(firstOpen === -1 ? 0 : firstOpen);
        applyState(p.state);
        if (isDone(p.state.attemptStatus)) void loadSummary();
      } catch (e) {
        if (!cancelled) setLoadError(e as ApiClientError);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [base, applyState, loadSummary]);

  // Poll the server: STOP / RESUME / END and clock drift.
  useEffect(() => {
    if (!paper || done) return;
    const t = setInterval(() => void poll(), POLL_MS);
    return () => clearInterval(t);
  }, [paper, done, poll]);

  // Local 1-second tick from the last server reading.
  useEffect(() => {
    if (!exam || exam.sessionStatus !== "live" || done) return;
    const t = setInterval(() => setLeft(Math.max(0, clock.seconds - Math.floor((Date.now() - clock.at) / 1000))), 1000);
    return () => clearInterval(t);
  }, [exam, clock, done]);

  // Five-minute warning and time-up handling.
  useEffect(() => {
    if (!exam || exam.sessionStatus !== "live" || done) return;
    if (left > 0 && left <= 300 && !warnedLow.current) {
      warnedLow.current = true;
      toast.warn("Time alert", "Only 5 minutes left. Your answers will be submitted automatically when time runs out.");
    }
    if (left <= 0 && clock.at && !finishing.current) {
      finishing.current = true;
      void (async () => {
        await flush();
        const s = await poll();
        if (s && isDone(s.attemptStatus)) {
          toast.info("Time is up", "Your examination was submitted automatically.");
          await loadSummary();
        } else {
          finishing.current = false;
        }
      })();
    }
    // flush is stable via refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, exam, done]);

  // Pick up a submission made elsewhere (auto-submit, admin END).
  useEffect(() => {
    if (exam && isDone(exam.attemptStatus) && !summary) void loadSummary();
  }, [exam, summary, loadSummary]);

  // ------------------------------------------------------------ saving
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      while (pending.current.size) {
        const [qid, payload] = pending.current.entries().next().value as [number, Pending];
        setSave((s) => ({ ...s, status: "saving" }));
        try {
          const r = await http.post<{ savedAt: string }>(`${base}/answer`, payload);
          if (pending.current.get(qid) === payload) pending.current.delete(qid);
          setNetwork(false);
          setSave({ status: "saved", at: new Date(r.savedAt) });
        } catch (e) {
          const err = e as ApiClientError;
          if (err.status === 0) {
            setNetwork(true);
            setSave((s) => ({ ...s, status: "error" }));
            return; // retried by the interval below
          }
          // Locked / closed: drop the change, refresh state so the overlay shows.
          pending.current.delete(qid);
          setSave((s) => ({ ...s, status: "error" }));
          toast.error("Answer not saved", err.message);
          void poll();
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [base, poll, setNetwork, toast]);

  useEffect(() => {
    if (!offline) return;
    const t = setInterval(() => {
      void poll().then(() => flush());
    }, 3000);
    return () => clearInterval(t);
  }, [offline, poll, flush]);

  const queue = useCallback(
    (qid: number, change: Omit<Pending, "questionId">) => {
      const prev = pending.current.get(qid) ?? { questionId: qid };
      pending.current.set(qid, { ...prev, ...change });
      void flush();
    },
    [flush]
  );

  // Warn before leaving with unsaved answers.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (pending.current.size && !done) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [done]);

  // ------------------------------------------------------------ navigation & answers
  const q = questions[cur];

  // Mark the current question visited (on the server too, so the palette survives a refresh).
  useEffect(() => {
    if (!q || q.visited || locked) return;
    setQuestions((qs) => qs.map((x) => (x.id === q.id ? { ...x, visited: true } : x)));
    queue(q.id, {});
  }, [q, locked, queue]);

  const go = useCallback(
    (i: number) => {
      if (i < 0 || i >= questions.length) return;
      setCur(i);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [questions.length]
  );

  const select = useCallback(
    (i: number | null) => {
      if (locked || !q) return;
      setQuestions((qs) => qs.map((x) => (x.id === q.id ? { ...x, selected: i, visited: true } : x)));
      queue(q.id, { selected: i });
    },
    [locked, q, queue]
  );

  const reviewNext = () => {
    if (locked || !q) return;
    const next = !q.markedForReview;
    setQuestions((qs) => qs.map((x) => (x.id === q.id ? { ...x, markedForReview: next, visited: true } : x)));
    queue(q.id, { markedForReview: next });
    if (next) go(Math.min(cur + 1, questions.length - 1));
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (locked || submitOpen || tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (["1", "2", "3", "4"].includes(e.key)) select(Number(e.key) - 1);
      else if (e.key === "ArrowRight") go(cur + 1);
      else if (e.key === "ArrowLeft") go(cur - 1);
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [locked, submitOpen, select, go, cur]);

  // ------------------------------------------------------------ proctoring
  useEffect(() => {
    if (!paper || done) return;
    const onHide = () => {
      if (document.visibilityState !== "hidden" || locked) return;
      void http
        .post<ExamState>(`${base}/event`, { type: "tab_switch" })
        .then((s) => {
          const max = paper.rules.maxTabSwitchWarnings;
          toast.warn("Tab switch detected", `Leaving the examination window is logged${max ? ` (warning ${s.tabSwitches} of ${max})` : ""}. Stay on this page.`);
        })
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [paper, done, locked, base, toast]);

  useEffect(() => {
    const on = () => void poll().then(() => flush());
    const off = () => setNetwork(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [poll, flush, setNetwork]);

  // ------------------------------------------------------------ submit
  const sectionOf = useCallback((i: number) => paper?.sections.find((s) => i >= s.from && i <= s.to) ?? null, [paper]);
  const section = sectionOf(cur);

  const counts = useMemo(() => {
    let answered = 0,
      review = 0,
      skipped = 0,
      notVisited = 0;
    for (const x of questions) {
      if (x.markedForReview) review++;
      if (x.selected !== null) answered++;
      else if (x.visited && !x.markedForReview) skipped++;
      if (!x.visited) notVisited++;
    }
    return { answered, review, skipped, notVisited };
  }, [questions]);

  const openSubmit = () => {
    if (locked) return;
    setConfirm(false);
    setSubmitOpen(true);
  };

  const finalSubmit = async () => {
    setSubmitting(true);
    try {
      await flush();
      if (pending.current.size) throw new ApiClientError(0, "NETWORK", "Some answers are not saved yet. Check your connection and try again.");
      const s = await http.post<Summary>(`${base}/submit`);
      setSubmitOpen(false);
      setSummary(s);
      setExam((e) => (e ? { ...e, attemptStatus: s.status, submissionCode: s.submissionCode } : e));
    } catch (e) {
      toast.error("Could not submit", (e as Error).message);
      void poll();
    } finally {
      setSubmitting(false);
    }
  };

  // ------------------------------------------------------------ render
  if (loadError)
    return (
      <div className="exam-page grid place-items-center p-6">
        <div className="card-x card-x-body max-w-[480px] w-full text-center">
          <ErrorState error={loadError} />
          <Link href="/student/exams" className="btn btn-navy mt-2">
            Back to my examinations
          </Link>
        </div>
      </div>
    );
  if (!paper || !q || !exam) return <LoadingBlock label="Loading your question paper…" className="min-h-screen" />;

  const timerClass = stopped ? "paused" : left <= 300 ? "warn" : "";

  return (
    <div className="exam-page">
      <header className="exam-top">
        <Link href="/student/dashboard" className="brand hidden md:flex" title="Dashboard">
          <span className="brand-mark" style={{ width: 38, height: 38 }}>
            <Stethoscope />
          </span>
        </Link>
        <div className="mr-auto leading-tight min-w-0">
          <div className="flex items-center gap-2">
            {stopped ? <Pill tone="gold">PAUSED</Pill> : <Pill live>LIVE</Pill>}
            <b className="font-head hidden sm:inline truncate">{paper.exam.title}</b>
          </div>
          <small className="text-ink-3">
            {paper.batch.name} · {paper.exam.totalQuestions} Questions · {paper.exam.totalMarks} Marks
          </small>
        </div>
        <span className={`save-ind hidden md:flex ${save.status === "saving" ? "saving" : save.status === "error" ? "error" : ""}`}>
          {save.status === "saving" ? (
            <>
              <Spinner /> Saving…
            </>
          ) : save.status === "error" ? (
            <>
              <CloudAlert className="w-4 h-4" /> Not saved — retrying
            </>
          ) : (
            <>
              <CloudCheck className="w-4 h-4" /> {save.at ? `Saved ${save.at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : "All answers saved"}
            </>
          )}
        </span>
        <div className={`exam-timer ${timerClass}`} title="Time remaining from the server clock">
          <Timer className="w-5 h-5" />
          <div>
            <div className="text-[0.68rem] opacity-75">{stopped ? "Paused" : "Time left"}</div>
            <div className="t">{hms(left)}</div>
          </div>
        </div>
        <button type="button" className="btn btn-teal hidden sm:inline-flex" disabled={locked} onClick={openSubmit}>
          <Send /> Submit
        </button>
      </header>

      <nav className="subject-tabs">
        {paper.sections.map((s) => {
          const slice = questions.slice(s.from, s.to + 1);
          return (
            <button key={s.subjectId} type="button" className={section?.subjectId === s.subjectId ? "active" : ""} onClick={() => go(s.from)}>
              {s.name}
              <span>
                {slice.filter((x) => x.selected !== null).length}/{slice.length}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="exam-body">
        <section className="q-panel">
          <div className="q-head">
            <div className="flex items-center gap-3">
              <span className="q-num">Question {cur + 1}</span>
              {section && <Pill tone="navy">{section.name}</Pill>}
              {q.markedForReview && <Pill tone="violet">Marked for review</Pill>}
            </div>
            <div className="flex gap-2 text-sm">
              <Pill tone="green">+{paper.exam.positiveMarks} Correct</Pill>
              <Pill tone="rose">−{paper.exam.negativeMarks} Incorrect</Pill>
            </div>
          </div>
          <div className="q-body">
            <div className="q-text">{q.text}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {q.imageUrl && <img src={q.imageUrl} alt={`Figure for question ${cur + 1}`} className="q-img" />}
            <div role="radiogroup" aria-label={`Options for question ${cur + 1}`}>
              {q.options.map((o, i) => (
                <button key={i} type="button" role="radio" aria-checked={q.selected === i} className={`opt ${q.selected === i ? "selected" : ""}`} disabled={locked} onClick={() => select(i)}>
                  <span className="k">{KEYS[i]}</span>
                  <span>{o}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="q-foot">
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="btn btn-ghost" disabled={cur === 0} onClick={() => go(cur - 1)}>
                <ChevronLeft /> Previous
              </button>
              <button type="button" className="btn btn-ghost" disabled={locked || q.selected === null} onClick={() => select(null)}>
                <Eraser /> Clear response
              </button>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="btn btn-light-navy !text-violet" disabled={locked} onClick={reviewNext}>
                <BookmarkPlus /> {q.markedForReview ? "Remove review mark" : "Mark for review & next"}
              </button>
              <button type="button" className="btn btn-navy" disabled={cur >= questions.length - 1} onClick={() => go(cur + 1)}>
                Save &amp; next <ChevronRight />
              </button>
            </div>
          </div>
        </section>

        <aside>
          <div className="palette">
            <div className="cand">
              <Avatar name={paper.candidate.name} src={paper.candidate.photoUrl} color={paper.candidate.avatarColor} size="lg" className="!rounded-xl" />
              <div className="leading-tight min-w-0">
                <b className="block truncate">{paper.candidate.name}</b>
                <div className="text-sm text-ink-3">{paper.candidate.regNo}</div>
                <div className="text-sm text-ink-3">Roll: {paper.candidate.rollNo}</div>
              </div>
            </div>
            <div className="counts">
              <div>
                <b className="text-green">{counts.answered}</b>
                <small>Answered</small>
              </div>
              <div>
                <b className="text-rose">{counts.skipped}</b>
                <small>Not answered</small>
              </div>
              <div>
                <b className="text-violet">{counts.review}</b>
                <small>Marked for review</small>
              </div>
              <div>
                <b className="text-ink-3">{counts.notVisited}</b>
                <small>Not visited</small>
              </div>
            </div>
            <div className="legend">
              <span>
                <i className="st-ans">&nbsp;</i> Answered
              </span>
              <span>
                <i className="st-skip">&nbsp;</i> Not answered
              </span>
              <span>
                <i className="st-rev">&nbsp;</i> Review
              </span>
              <span>
                <i className="st-ansrev">&nbsp;</i> Ans. + review
              </span>
            </div>
            {section && (
              <div className="mb-2">
                <b className="text-sm">
                  {section.name} · Q{section.from + 1}–{section.to + 1}
                </b>
              </div>
            )}
            <div className="qgrid">
              {questions.slice(section?.from ?? 0, (section?.to ?? questions.length - 1) + 1).map((x, k) => {
                const i = (section?.from ?? 0) + k;
                return (
                  <button key={x.id} type="button" className={`qbtn ${statusClass(x)} ${i === cur ? "current" : ""}`} onClick={() => go(i)} aria-label={`Question ${i + 1}`}>
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn btn-teal w-full mt-4" disabled={locked} onClick={openSubmit}>
              <Send /> Submit examination
            </button>
            <div className="text-xs text-ink-3 text-center mt-2 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Session secured · activity logged
            </div>
          </div>
        </aside>
      </div>

      {offline && (
        <div className="net-bar">
          <Spinner /> Connection lost. Reconnecting… your answers are safe.
        </div>
      )}

      <Modal
        open={submitOpen}
        onClose={() => !submitting && setSubmitOpen(false)}
        title="Submit examination?"
        footer={
          <>
            <button type="button" className="btn btn-ghost" disabled={submitting} onClick={() => setSubmitOpen(false)}>
              Return to exam
            </button>
            <button type="button" className="btn btn-teal" disabled={!confirm || submitting} onClick={() => void finalSubmit()}>
              {submitting ? <Spinner /> : <Send />} Final submit
            </button>
          </>
        }
      >
        <p className="text-ink-2 mb-4">
          Check your attempt summary. <b>Once you submit, you cannot change your answers.</b>
        </p>
        <div className="table-wrap border border-line rounded-lg mb-4">
          <table className="table-x">
            <thead>
              <tr>
                <th>Subject</th>
                <th className="!text-center">Answered</th>
                <th className="!text-center">Review</th>
                <th className="!text-center">Unanswered</th>
              </tr>
            </thead>
            <tbody>
              {paper.sections.map((s) => {
                const sl = questions.slice(s.from, s.to + 1);
                const a = sl.filter((x) => x.selected !== null).length;
                return (
                  <tr key={s.subjectId}>
                    <td className="t-strong">{s.name}</td>
                    <td className="text-center text-green font-semibold">{a}</td>
                    <td className="text-center text-violet">{sl.filter((x) => x.markedForReview).length}</td>
                    <td className="text-center text-rose">{sl.length - a}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {left <= 300 && (
          <p className="text-sm text-ink-3 mb-3">
            <Info className="inline w-4 h-4" /> {hms(left)} left on the server clock.
          </p>
        )}
        <Check checked={confirm} onChange={setConfirm} label={<span className="text-sm">I confirm that I want to submit my examination now.</span>} />
      </Modal>

      {stopped && !done && (
        <div className="exam-overlay">
          <div className="box">
            <div className="overlay-ico ico-rose">
              <OctagonX />
            </div>
            <h4 className="font-extrabold text-xl mb-2">Examination stopped</h4>
            <p className="text-ink-2 mb-4">
              The administrator has stopped <b>{paper.exam.title}</b> for {paper.batch.name}. Your answers up to{" "}
              <b>{exam.stoppedAt ? new Date(exam.stoppedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "now"}</b> are saved and can no longer be changed.
            </p>
            <div className="bg-bg rounded-xl p-4 text-sm text-ink-2 mb-6 text-left flex gap-2">
              <Info className="w-4 h-4 text-navy-800 shrink-0 mt-0.5" /> You are still logged in. If the administrator resumes the examination, this screen closes on its own and the timer continues.
            </div>
            <Link href="/student/dashboard" className="btn btn-navy w-full">
              Go to my dashboard
            </Link>
          </div>
        </div>
      )}

      {!done && exam.sessionStatus === "ended" && (
        <div className="exam-overlay">
          <div className="box">
            <div className="overlay-ico ico-gold">
              <Timer />
            </div>
            <h4 className="font-extrabold text-xl mb-2">Examination closed</h4>
            <p className="text-ink-2 mb-6">This examination has ended. Your saved answers are kept and will be evaluated by the examination cell.</p>
            <Link href="/student/dashboard" className="btn btn-navy w-full">
              Back to dashboard
            </Link>
          </div>
        </div>
      )}

      {done && (
        <div className="exam-overlay">
          <div className="box">
            <div className="overlay-ico ico-green">
              <CircleCheck />
            </div>
            <h4 className="font-extrabold text-xl mb-2">Examination submitted</h4>
            <p className="text-ink-2 mb-4">
              Your answers for <b>{paper.exam.title}</b> have been recorded{summary?.status === "auto_submitted" ? " automatically when the time ended" : ""}. Results will appear on your dashboard after the examination cell reviews and publishes them.
            </p>
            <div className="grid grid-cols-3 gap-2 mb-6 text-sm">
              <div className="bg-bg rounded-xl p-2">
                <b className="block text-lg text-green">{summary?.answered ?? counts.answered}</b>Answered
              </div>
              <div className="bg-bg rounded-xl p-2">
                <b className="block text-lg text-violet">{summary?.review ?? counts.review}</b>Review
              </div>
              <div className="bg-bg rounded-xl p-2">
                <b className="block text-lg text-rose">{summary?.unanswered ?? questions.length - counts.answered}</b>Unanswered
              </div>
            </div>
            {(summary?.submissionCode ?? exam.submissionCode) && (
              <div className="text-sm text-ink-3 mb-4">
                Submission ID: <code>{summary?.submissionCode ?? exam.submissionCode}</code>
              </div>
            )}
            <Link href="/student/dashboard" className="btn btn-navy w-full">
              Back to dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
