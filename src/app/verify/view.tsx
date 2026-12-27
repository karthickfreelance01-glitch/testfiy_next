"use client";

import { BadgeCheck, OctagonX, ScanBarcode } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAction } from "@/hooks/use-api";
import { http, qs } from "@/lib/client";
import { useInstitution } from "@/components/site";
import { Brand, FormError, Pill, Spinner } from "@/components/ui";

type Result =
  | { valid: false; scorecardNo?: string }
  | { valid: true; scorecardNo: string; candidate: string; rollNo: string | null; exam: string; batch: string; totalScore: number; maxScore: number; batchRank: number | null; overallRank: number | null; declaredOn: string | null };

export default function VerifyView() {
  const params = useSearchParams();
  const router = useRouter();
  const inst = useInstitution();
  const initial = params.get("sc") ?? "";
  const [no, setNo] = useState(initial);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { run, busy } = useAction();

  const verify = (value: string) =>
    run("verify", async () => {
      setError(null);
      setResult(null);
      try {
        setResult(await http.get<Result>(`/api/public/verify${qs({ sc: value.trim() })}`));
      } catch (e) {
        setError((e as Error).message);
      }
    });

  useEffect(() => {
    if (initial) void verify(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  return (
    <div className="min-h-screen bg-bg">
      <nav className="site-nav py-2">
        <div className="container-x flex items-center justify-between">
          <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
          <Link href="/" className="btn btn-ghost btn-sm">
            Home
          </Link>
        </div>
      </nav>
      <div className="container-x py-10" style={{ maxWidth: 720 }}>
        <div className="text-center mb-6">
          <h2 className="font-extrabold text-3xl">Verify a scorecard</h2>
          <p className="text-ink-2 mt-2">Scan the QR code on a scorecard, or enter its scorecard number below.</p>
        </div>
        <form
          className="card-x card-x-body mb-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!no.trim()) return;
            router.replace(`/verify${qs({ sc: no.trim() })}`);
            void verify(no);
          }}
        >
          <div className="input-group">
            <span className="input-group-text">
              <ScanBarcode className="w-5 h-5" />
            </span>
            <input className="form-control !rounded-none !text-base" value={no} onChange={(e) => setNo(e.target.value.toUpperCase())} placeholder="SC-NMX03-B03-000142" required />
            <button className="btn btn-navy !rounded-l-none" disabled={!!busy}>
              {busy ? <Spinner /> : "Verify"}
            </button>
          </div>
        </form>
        <FormError message={error} />
        {result && result.valid && (
          <div className="card-x fade-up overflow-hidden">
            <div className="card-x-head" style={{ background: "var(--color-green-soft)" }}>
              <h5 className="!text-green flex items-center gap-2">
                <BadgeCheck className="w-5 h-5" /> Genuine scorecard
              </h5>
              <Pill tone="green">Verified</Pill>
            </div>
            <div className="card-x-body">
              <dl className="kv">
                <dt>Scorecard No.</dt>
                <dd>{result.scorecardNo}</dd>
                <dt>Candidate</dt>
                <dd>{result.candidate}</dd>
                <dt>Roll No.</dt>
                <dd>{result.rollNo ?? "—"}</dd>
                <dt>Examination</dt>
                <dd>{result.exam}</dd>
                <dt>Batch</dt>
                <dd>{result.batch}</dd>
                <dt>Total marks</dt>
                <dd>
                  {result.totalScore} / {result.maxScore}
                </dd>
                <dt>Rank</dt>
                <dd>
                  {result.batchRank ?? "—"} (Batch) · {result.overallRank ?? "—"} (Overall)
                </dd>
                <dt>Declared on</dt>
                <dd>{result.declaredOn ?? "—"}</dd>
              </dl>
            </div>
          </div>
        )}
        {result && !result.valid && (
          <div className="card-x fade-up overflow-hidden">
            <div className="card-x-head" style={{ background: "var(--color-rose-soft)" }}>
              <h5 className="!text-rose flex items-center gap-2">
                <OctagonX className="w-5 h-5" /> Not verified
              </h5>
              <Pill tone="rose">Invalid</Pill>
            </div>
            <div className="card-x-body text-ink-2 text-sm">No published scorecard matches this number, or its details have been altered. Check the number and try again, or contact the examination cell.</div>
          </div>
        )}
      </div>
    </div>
  );
}
