"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import type { SceneVariant } from "./hero-scene";

/* Three.js is heavy: it is code-split and only fetched in the browser, when a scene is close to view. */
const Scene = dynamic(() => import("./hero-scene"), { ssr: false });

/** If WebGL throws (lost context, driver bug) the static illustration simply stays. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

/**
 * A box of fixed proportions (so nothing shifts) that shows the static `fallback`
 * first and swaps in the 3D scene when it is near the screen. Reduced motion,
 * Save-Data and browsers without WebGL keep the fallback. The render loop stops
 * while the box is off screen.
 */
export function Stage3D({ variant, fallback, className = "", label }: { variant: SceneVariant; fallback: ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const scroll = useRef(0);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const [lite, setLite] = useState(false);
  const [visible, setVisible] = useState(false);

  // Load once the box is close to the screen and the browser is idle.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const w = window as IdleWindow;
    let idle = 0;
    const start = () => {
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || conn?.saveData || !hasWebGL()) return;
      setLite(window.matchMedia("(max-width: 991px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4);
      setLoad(true);
    };
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        idle = w.requestIdleCallback ? w.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 250);
      },
      { rootMargin: "250px" }
    );
    const onScreen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.02 });
    near.observe(el);
    onScreen.observe(el);
    return () => {
      near.disconnect();
      onScreen.disconnect();
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      // Next.js keeps the previous page hidden after navigating. Drop the canvas so a
      // fresh WebGL context is made when the visitor comes back.
      setLoad(false);
      setReady(false);
    };
  }, []);

  // Mouse and scroll position feed the camera.
  useEffect(() => {
    const el = ref.current;
    if (!el || !load) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const trigger = ScrollTrigger.create({
        trigger: el,
        start: "center center",
        end: "bottom top",
        onUpdate: (self) => {
          scroll.current = self.progress;
        },
      });
      cleanup = () => trigger.kill();
    })();
    return () => {
      cancelled = true;
      cleanup?.();
      window.removeEventListener("pointermove", onMove);
    };
  }, [load]);

  return (
    <div ref={ref} className={`stage3d ${ready ? "is-ready" : ""} ${className}`} role="img" aria-label={label}>
      <div className="stage3d-fallback" aria-hidden>
        {fallback}
      </div>
      {load && (
        <div className="stage3d-canvas" aria-hidden>
          <SceneBoundary onError={() => setReady(false)}>
            <Scene variant={variant} active={visible} lite={lite} pointer={pointer} scroll={scroll} onReady={() => setReady(true)} />
          </SceneBoundary>
        </div>
      )}
    </div>
  );
}
