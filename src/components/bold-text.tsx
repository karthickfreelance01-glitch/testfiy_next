import { Fragment } from "react";

/**
 * Renders audit-log text where <b>…</b> marks emphasis. Everything else is
 * plain text (React escapes it), so user names in messages cannot inject HTML.
 */
export function BoldText({ text }: { text: string }) {
  const parts = text.split(/<\/?b>/i);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <b key={i}>{p}</b> : <Fragment key={i}>{p.replace(/<[^>]*>/g, "")}</Fragment>))}
    </>
  );
}
