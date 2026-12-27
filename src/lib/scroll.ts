import type { MouseEvent } from "react";

/** Smooth-scroll to a section of the current page. The address bar is left untouched (no #hash). */
export function scrollToSection(hash: string) {
  const id = hash.replace(/^\/?#/, "");
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  if (!id || id === "home") {
    window.scrollTo({ top: 0, behavior });
  } else {
    document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
  }
  // Drop a hash that came from an earlier navigation, e.g. /#exams opened from another page.
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

/** onClick for in-page links: keeps modified clicks (new tab, etc.) working normally. */
export function scrollToHash(e: MouseEvent<HTMLElement>, hash: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  scrollToSection(hash);
}
