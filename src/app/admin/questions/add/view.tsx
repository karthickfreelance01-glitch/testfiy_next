"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { QuestionForm } from "@/components/questions/question-form";
import { Async, PageHead } from "@/components/ui";
import { useAdminOptions } from "@/hooks/use-options";

export default function AddQuestionView() {
  const options = useAdminOptions();
  const router = useRouter();
  return (
    <AppShell panel="admin" title="Add Questions" crumb="Question Bank">
      <PageHead
        title="Add a question"
        sub="Type the question, mark the correct option and save it to the bank."
        actions={
          <Link className="btn btn-ghost" href="/admin/questions/import">
            <FileUp /> Import many at once
          </Link>
        }
      />
      <Async state={options}>
        {(data) => (
          <QuestionForm
            inline
            question={null}
            options={data}
            onClose={() => router.push("/admin/questions")}
            onSaved={(again) => {
              if (!again) router.push("/admin/questions");
            }}
          />
        )}
      </Async>
    </AppShell>
  );
}
