"use client";

import { m, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import dynamic from "next/dynamic";
import { Component, createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/* The 3D scene is heavy: it is code-split and only fetched in the browser. */
const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false });

interface Parallax {
  mx: MotionValue<number>;
  my: MotionValue<number>;
}
const ParallaxCtx = createContext<Parallax | null>(null);

/** Mouse-driven offset (in px) for floating DOM cards. Deeper = moves more. */
export function useParallax(depth: number) {
  const ctx = useContext(ParallaxCtx);
  const idle = useMotionValue(0);
  const x = useTransform(ctx?.mx ?? idle, (v) => v * depth);
  const y = useTransform(ctx?.my ?? idle, (v) => v * depth);
  return { x, y };
}

/** A DOM card that floats up and down and drifts with the mouse. */
export function Floater({ children, depth = 18, delay = 0, className, style }: { children: ReactNode; depth?: number; delay?: number; className?: string; style?: CSSProperties }) {
  const { x, y } = useParallax(depth);
  const reduce = useReducedMotion();
  return (
    <m.div className={className} style={{ x, y, ...style }}>
      <m.div animate={reduce ? undefined : { y: [0, -9, 0] }} transition={{ duration: 5 + delay, repeat: Infinity, ease: "easeInOut", delay }}>
        {children}
      </m.div>
    </m.div>
  );
}

/** Leans its child towards the mouse. Used for the main exam card in the hero. */
export function ParallaxTilt({ children, className, max = 6 }: { children: ReactNode; className?: string; max?: number }) {
  const ctx = useContext(ParallaxCtx);
  const idle = useMotionValue(0);
  const rotateY = useTransform(ctx?.mx ?? idle, (v) => v * max);
  const rotateX = useTransform(ctx?.my ?? idle, (v) => v * -max);
  return (
    <m.div className={className} style={{ rotateX, rotateY, transformPerspective: 1100 }}>
      {children}
    </m.div>
  );
}

/** If WebGL throws (lost context, driver bug) the CSS backdrop simply stays. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Right-hand side of the hero. Renders a CSS backdrop immediately, then (after the
 * page is idle) streams in the Three.js scene. Skips 3D for reduced-motion, Save-Data
 * and devices without WebGL, and pauses rendering when scrolled out of view.
 */
export function HeroStage({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const scroll = useRef(0);
  const reduce = useReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 55, damping: 16, mass: 0.7 });
  const my = useSpring(rawY, { stiffness: 55, damping: 16, mass: 0.7 });

  const [mode, setMode] = useState<"pending" | "3d" | "static">("pending");
  const [lite, setLite] = useState(false);
  const [visible, setVisible] = useState(true);

  // Decide whether to load the 3D scene, once the browser is idle.
  useEffect(() => {
    const w = window as IdleWindow;
    const run = () => {
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      setLite(window.matchMedia("(max-width: 767px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4);
      setMode(reduce || conn?.saveData || !hasWebGL() ? "static" : "3d");
    };
    const id = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 1500 }) : window.setTimeout(run, 250);
    return () => {
      if (w.cancelIdleCallback) w.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, [reduce]);

  // Pause the WebGL loop while the hero is off-screen.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Mouse position drives both the DOM parallax and the 3D camera.
  useEffect(() => {
    if (reduce) return;
    const onMove = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -((e.clientY / window.innerHeight) * 2 - 1);
      pointer.current.x = x;
      pointer.current.y = y;
      rawX.set(x);
      rawY.set(y);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduce, rawX, rawY]);

  // GSAP: scroll progress through the hero feeds the 3D rig; background orbs drift.
  useEffect(() => {
    const section = ref.current?.closest("section");
    if (!section || reduce) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        ScrollTrigger.create({
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: true,
          onUpdate: (self) => {
            scroll.current = self.progress;
          },
        });
        gsap.to(".hero-orb-a", { yPercent: 35, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: true } });
        gsap.to(".hero-orb-b", { yPercent: -25, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: true } });
      }, section);
      cleanup = () => ctx.revert();
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [reduce]);

  return (
    <ParallaxCtx.Provider value={{ mx, my }}>
      <div ref={ref} className={`hero-stage ${className}`}>
        <div className="stage-backdrop" aria-hidden>
          <span className="ring r1" />
          <span className="ring r2" />
          <span className="ring r3" />
          <span className="glow" />
        </div>
        {mode === "3d" && (
          <div className="stage-canvas" aria-hidden>
            <SceneBoundary>
              <HeroScene active={visible} lite={lite} pointer={pointer} scroll={scroll} />
            </SceneBoundary>
          </div>
        )}
        <div className="stage-content">{children}</div>
      </div>
    </ParallaxCtx.Provider>
  );
}
