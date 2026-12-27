"use client";

import { Environment, Float, Lightformer, RoundedBox, Sparkles } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";

/**
 * The 3D scenes of the public site. Everything is built from primitives and one
 * canvas-drawn texture, so there are no model, image or font downloads.
 * Loaded lazily by <Stage3D>; never rendered on the server.
 */

export type SceneVariant = "hero" | "about" | "cta";

export interface SceneProps {
  variant: SceneVariant;
  /** Stop rendering while the scene is off-screen. */
  active: boolean;
  /** Fewer objects, particles and pixels for phones and low-power devices. */
  lite: boolean;
  /** Pointer position in -1..1 (x right, y up), written by <Stage3D>. */
  pointer: RefObject<{ x: number; y: number }>;
  /** Scroll progress 0..1 past the scene, written by GSAP ScrollTrigger. */
  scroll: RefObject<number>;
  onReady: () => void;
}

const NAVY = "#071D3B";
const ROYAL = "#102D52";
const BLUE = "#2A5A9C";
const GOLD = "#E5A323";
const LIGHT_GOLD = "#F8D77A";
const WHITE = "#FFFFFF";

type Vec = [number, number, number];
type Placed = { position: Vec; scale?: number; rotation?: Vec };

const Gold = ({ glow = 0.12 }: { glow?: number }) => <meshStandardMaterial color={GOLD} metalness={0.75} roughness={0.25} emissive={GOLD} emissiveIntensity={glow} />;
const Navy = () => <meshStandardMaterial color={ROYAL} metalness={0.35} roughness={0.35} />;

/* ------------------------------------------------------------------ rig */
/** Moves the scene and camera gently with the mouse and the page scroll. */
function Rig({ pointer, scroll, width, children }: Pick<SceneProps, "pointer" | "scroll"> & { width: number; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 3.2);
    const px = THREE.MathUtils.clamp(pointer.current.x, -1, 1);
    const py = THREE.MathUtils.clamp(pointer.current.y, -1, 1);
    const sp = scroll.current;
    // Fit the composition into narrow containers.
    const visible = 2 * Math.tan(THREE.MathUtils.degToRad(19)) * 8.5 * (state.size.width / state.size.height);
    const fit = Math.min(1, visible / width);

    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, px * 0.22 + sp * 0.5, k);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -py * 0.1, k);
    g.position.y = THREE.MathUtils.lerp(g.position.y, sp * 1.2, k);
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, fit, k));

    const cam = state.camera;
    cam.position.x = THREE.MathUtils.lerp(cam.position.x, px * 0.45, k);
    cam.position.y = THREE.MathUtils.lerp(cam.position.y, 0.7 + py * 0.3, k);
    cam.lookAt(0, 0, 0);
  });
  return <group ref={group}>{children}</group>;
}

/** Slow turn around the vertical axis (or a gentle swing for flat objects). */
function Spin({ speed = 0.4, swing, children, ...p }: { speed?: number; swing?: number; children: ReactNode } & Placed) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    if (swing) ref.current.rotation.y = Math.sin(clock.elapsedTime * speed) * swing;
    else ref.current.rotation.y += dt * speed;
  });
  return (
    <group {...p}>
      <group ref={ref}>{children}</group>
    </group>
  );
}

const Floating = ({ children, speed = 1.3 }: { children: ReactNode; speed?: number }) => (
  <Float speed={speed} rotationIntensity={0.18} floatIntensity={0.55}>
    {children}
  </Float>
);

/* --------------------------------------------------------------- laptop */
function drawExam(c: CanvasRenderingContext2D, seconds: number) {
  const box = (x: number, y: number, w: number, h: number, fill: string, r = 10, stroke?: string) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 2;
      c.stroke();
    }
  };
  const text = (t: string, x: number, y: number, size: number, color: string, weight = 500, align: CanvasTextAlign = "left") => {
    c.font = `${weight} ${size}px Inter, Segoe UI, sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(t, x, y);
  };
  const pad = (n: number) => String(n).padStart(2, "0");

  box(0, 0, 1024, 640, "#F5F7FB", 0);
  box(0, 0, 1024, 76, NAVY, 0);
  text("TESTIFY", 32, 48, 28, LIGHT_GOLD, 800);
  text("NEET Model Examination", 190, 47, 22, WHITE, 600);
  box(830, 18, 164, 42, GOLD, 21);
  text(`${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`, 912, 47, 24, NAVY, 800, "center");

  box(28, 100, 656, 510, WHITE, 16, "#E3E8F0");
  text("QUESTION 12 · ZOOLOGY", 56, 144, 18, "#8A5A08", 800);
  text("The pacemaker of the human heart is the:", 56, 190, 28, "#17243A", 700);
  ["Atrium", "Ventricle", "SA node", "Aorta"].forEach((option, i) => {
    const y = 222 + i * 74;
    const chosen = i === 2;
    box(56, y, 600, 58, chosen ? "#FDF4DF" : WHITE, 12, chosen ? GOLD : "#D7DEE9");
    c.beginPath();
    c.arc(92, y + 29, 14, 0, Math.PI * 2);
    c.fillStyle = chosen ? GOLD : WHITE;
    c.fill();
    c.strokeStyle = chosen ? GOLD : "#94A3B8";
    c.stroke();
    text(option, 124, y + 37, 24, "#17243A", chosen ? 700 : 500);
  });
  box(56, 532, 170, 52, "#EEF2F8", 12);
  text("Previous", 141, 566, 21, ROYAL, 700, "center");
  box(486, 532, 170, 52, NAVY, 12);
  text("Save & Next", 571, 566, 21, WHITE, 700, "center");

  box(708, 100, 288, 510, WHITE, 16, "#E3E8F0");
  text("Question palette", 732, 142, 20, "#17243A", 800);
  for (let i = 0; i < 30; i++) {
    const x = 732 + (i % 5) * 49;
    const y = 166 + Math.floor(i / 5) * 49;
    const state = i === 11 ? GOLD : i < 11 ? (i % 7 === 4 ? "#7C3AED" : "#15803D") : "#E3E8F0";
    box(x, y, 40, 40, state, 8);
    text(String(i + 1), x + 20, y + 26, 16, i > 11 ? ROYAL : WHITE, 700, "center");
  }
  box(732, 534, 240, 52, GOLD, 12);
  text("Submit", 852, 568, 22, NAVY, 800, "center");
}

function Laptop(p: Placed) {
  const { canvas, texture } = useMemo(() => {
    const el = document.createElement("canvas");
    el.width = 1024;
    el.height = 640;
    const tex = new THREE.CanvasTexture(el);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: el, texture: tex };
  }, []);
  const shown = useRef(-1);
  const ref = useRef<THREE.Group>(null);

  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = -0.16 + Math.sin(clock.elapsedTime * 0.45) * 0.07;
    // The countdown on the screen ticks once a second; only then is it redrawn.
    const second = Math.floor(clock.elapsedTime);
    if (second === shown.current) return;
    shown.current = second;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawExam(ctx, Math.max(0, 9678 - second));
    texture.needsUpdate = true;
  });

  return (
    <group {...p}>
      <group ref={ref}>
        <group position={[0, 0.5, 0]} rotation={[-0.07, 0, 0]}>
          <RoundedBox args={[3.56, 2.3, 0.09]} radius={0.07} smoothness={4}>
            <meshStandardMaterial color={NAVY} metalness={0.6} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0, 0.05]}>
            <planeGeometry args={[3.36, 2.1]} />
            <meshBasicMaterial map={texture} toneMapped={false} />
          </mesh>
        </group>
        <group position={[0, -0.72, 0.72]}>
          <RoundedBox args={[3.9, 0.11, 1.55]} radius={0.05} smoothness={3}>
            <meshStandardMaterial color="#C9D2E2" metalness={0.75} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0.061, -0.12]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.3, 0.85]} />
            <meshStandardMaterial color={ROYAL} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.062, 0.54]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.05, 0.34]} />
            <meshStandardMaterial color="#AEB9CD" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.02, 0.78]}>
            <boxGeometry args={[1.1, 0.045, 0.02]} />
            <Gold />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------- graduation cap */
function GradCap({ spin = 0.5, ...p }: Placed & { spin?: number }) {
  return (
    <group {...p}>
      <group rotation={[0.38, 0, -0.1]}>
        <Spin position={[0, 0, 0]} speed={spin}>
          <mesh position={[0, 0.22, 0]} rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[1.5, 0.09, 1.5]} />
            <Navy />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.5, 0.56, 0.46, 32]} />
            <Navy />
          </mesh>
          <mesh position={[0, -0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.555, 0.035, 10, 48]} />
            <Gold />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <sphereGeometry args={[0.09, 18, 18]} />
            <Gold glow={0.3} />
          </mesh>
          {/* tassel */}
          <mesh position={[0.42, 0.285, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 0.86, 8]} />
            <Gold />
          </mesh>
          <mesh position={[0.86, 0.04, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.5, 8]} />
            <Gold />
          </mesh>
          <mesh position={[0.86, -0.32, 0]}>
            <coneGeometry args={[0.11, 0.3, 16]} />
            <Gold glow={0.25} />
          </mesh>
        </Spin>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ DNA */
const DNA_PAIRS = 22;

function Dna(p: Placed) {
  const spheres = useRef<THREE.InstancedMesh>(null);
  const rungs = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const s = spheres.current;
    const r = rungs.current;
    if (!s || !r) return;
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < DNA_PAIRS; i++) {
      const y = (i - (DNA_PAIRS - 1) / 2) * 0.2;
      const a = i * 0.55;
      [1, -1].forEach((side, n) => {
        d.rotation.set(0, 0, 0);
        d.position.set(Math.cos(a) * 0.45 * side, y, Math.sin(a) * 0.45 * side);
        d.updateMatrix();
        s.setMatrixAt(i * 2 + n, d.matrix);
        s.setColorAt(i * 2 + n, c.set(n ? BLUE : GOLD));
      });
      d.position.set(0, y, 0);
      d.rotation.set(0, -a, Math.PI / 2, "YXZ");
      d.updateMatrix();
      r.setMatrixAt(i, d.matrix);
    }
    s.instanceMatrix.needsUpdate = true;
    if (s.instanceColor) s.instanceColor.needsUpdate = true;
    r.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group {...p}>
      <Spin position={[0, 0, 0]} speed={0.55}>
        <instancedMesh ref={spheres} args={[undefined, undefined, DNA_PAIRS * 2]}>
          <sphereGeometry args={[0.09, 14, 14]} />
          <meshStandardMaterial roughness={0.25} metalness={0.35} />
        </instancedMesh>
        <instancedMesh ref={rungs} args={[undefined, undefined, DNA_PAIRS]}>
          <cylinderGeometry args={[0.018, 0.018, 0.9, 8]} />
          <meshStandardMaterial color="#AFC0DC" roughness={0.4} />
        </instancedMesh>
      </Spin>
    </group>
  );
}

/* ---------------------------------------------------------- stethoscope */
function Stethoscope(p: Placed) {
  const tubes = useMemo(() => {
    const curve = (points: Vec[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v))), 56, 0.065, 10, false);
    return [
      curve([[-0.55, 1.15, 0.1], [-0.68, 0.7, 0], [-0.45, 0.2, 0], [0, 0, 0]]),
      curve([[0.55, 1.15, 0.1], [0.68, 0.7, 0], [0.45, 0.2, 0], [0, 0, 0]]),
      curve([[0, 0, 0], [0, -0.55, 0.05], [0.3, -0.98, 0.1], [0.8, -0.85, 0.1], [0.9, -0.4, 0.15]]),
    ];
  }, []);
  useEffect(() => () => tubes.forEach((t) => t.dispose()), [tubes]);
  return (
    <group {...p}>
      <Spin position={[0, 0, 0]} speed={0.6} swing={0.55}>
        {tubes.map((geometry, i) => (
          <mesh key={i} geometry={geometry}>
            <Navy />
          </mesh>
        ))}
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} position={[x, 1.18, 0.1]}>
            <sphereGeometry args={[0.11, 16, 16]} />
            <Gold />
          </mesh>
        ))}
        <group position={[0.9, -0.22, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[0.3, 0.3, 0.14, 40]} />
            <meshStandardMaterial color="#DCE3EF" metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.075, 0]}>
            <torusGeometry args={[0.24, 0.035, 12, 48]} />
            <Gold />
          </mesh>
        </group>
      </Spin>
    </group>
  );
}

/* ----------------------------------------------------- cards and charts */
const FILLED = new Set([1, 6, 8, 11, 14, 19]);

function AnswerCard(p: Placed) {
  return (
    <group {...p}>
      <RoundedBox args={[1.5, 1.95, 0.07]} radius={0.09} smoothness={4}>
        <meshStandardMaterial color={WHITE} roughness={0.45} />
      </RoundedBox>
      <mesh position={[0, 0.77, 0.045]}>
        <boxGeometry args={[1.1, 0.09, 0.01]} />
        <meshBasicMaterial color={NAVY} />
      </mesh>
      {Array.from({ length: 20 }, (_, i) => (
        <mesh key={i} position={[-0.45 + (i % 4) * 0.3, 0.42 - Math.floor(i / 4) * 0.3, 0.045]}>
          {FILLED.has(i) ? <circleGeometry args={[0.078, 20]} /> : <ringGeometry args={[0.062, 0.08, 20]} />}
          <meshBasicMaterial color={FILLED.has(i) ? GOLD : BLUE} />
        </mesh>
      ))}
    </group>
  );
}

const BARS = [0.45, 0.75, 0.6, 0.95, 0.8];

function Chart(p: Placed) {
  const bars = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    bars.current.forEach((mesh, i) => {
      if (!mesh) return;
      const h = BARS[i] * 0.9 * (0.82 + 0.18 * Math.sin(clock.elapsedTime * 1.4 + i));
      mesh.scale.y = h;
      mesh.position.y = -0.5 + h / 2;
    });
  });
  return (
    <group {...p}>
      <RoundedBox args={[1.9, 1.35, 0.07]} radius={0.1} smoothness={4}>
        <meshStandardMaterial color={WHITE} roughness={0.4} />
      </RoundedBox>
      {BARS.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          position={[-0.6 + i * 0.3, 0, 0.07]}
        >
          <boxGeometry args={[0.17, 1, 0.07]} />
          <meshStandardMaterial color={i % 2 ? ROYAL : GOLD} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------ science and geometry */
const TETRA = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.78));

function Molecule(p: Placed) {
  const bonds = useMemo(() => TETRA.map((v) => ({ v, at: v.clone().multiplyScalar(0.5), turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()) })), []);
  return (
    <group {...p}>
      <Spin position={[0, 0, 0]} speed={0.5}>
        <mesh>
          <sphereGeometry args={[0.3, 24, 24]} />
          <Navy />
        </mesh>
        {bonds.map((b, i) => (
          <group key={i}>
            <mesh position={b.at} quaternion={b.turn}>
              <cylinderGeometry args={[0.035, 0.035, b.v.length(), 10]} />
              <meshStandardMaterial color="#AFC0DC" roughness={0.3} />
            </mesh>
            <mesh position={b.v}>
              <sphereGeometry args={[0.19, 20, 20]} />
              {i % 2 ? <meshStandardMaterial color={BLUE} roughness={0.3} /> : <Gold />}
            </mesh>
          </group>
        ))}
      </Spin>
    </group>
  );
}

function Atom(p: Placed) {
  const electrons = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    electrons.current.forEach((g, i) => {
      if (g) g.rotation.z = clock.elapsedTime * (1.1 + i * 0.28) + i * 2;
    });
  });
  return (
    <group {...p}>
      <mesh>
        <icosahedronGeometry args={[0.24, 1]} />
        <Gold glow={0.35} />
      </mesh>
      {[0, Math.PI / 3, -Math.PI / 3].map((z, i) => (
        <group key={z} rotation={[Math.PI / 2.3, 0, z]}>
          <mesh>
            <torusGeometry args={[0.95, 0.012, 8, 96]} />
            <meshBasicMaterial color={BLUE} transparent opacity={0.55} />
          </mesh>
          <group
            ref={(el) => {
              electrons.current[i] = el;
            }}
          >
            <mesh position={[0.95, 0, 0]}>
              <sphereGeometry args={[0.085, 16, 16]} />
              <Navy />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

function Cross(p: Placed) {
  return (
    <group {...p}>
      <Spin position={[0, 0, 0]} speed={0.8}>
        <RoundedBox args={[0.7, 0.24, 0.24]} radius={0.06}>
          <Gold />
        </RoundedBox>
        <RoundedBox args={[0.24, 0.7, 0.24]} radius={0.06}>
          <Gold />
        </RoundedBox>
      </Spin>
    </group>
  );
}

function Shape({ kind, color, ...p }: Placed & { kind: "ring" | "gem" | "pill"; color: "gold" | "navy" }) {
  return (
    <group {...p}>
      <Spin position={[0, 0, 0]} speed={0.9}>
        <mesh rotation={[0.6, 0, 0.5]}>
          {kind === "ring" ? <torusGeometry args={[0.26, 0.085, 16, 40]} /> : kind === "gem" ? <octahedronGeometry args={[0.28]} /> : <capsuleGeometry args={[0.13, 0.32, 8, 16]} />}
          {color === "gold" ? <Gold /> : <Navy />}
        </mesh>
      </Spin>
    </group>
  );
}

function Books(p: Placed) {
  const books: [string, number, number, number][] = [
    [ROYAL, 2.3, -0.3, 0],
    [GOLD, 2.0, 0, 0.12],
    ["#F5F7FB", 1.75, 0.3, -0.08],
  ];
  return (
    <group {...p}>
      {books.map(([color, width, y, turn]) => (
        <group key={color} position={[0, y, 0]} rotation={[0, turn, 0]}>
          <RoundedBox args={[width, 0.27, 1.35]} radius={0.05}>
            <meshStandardMaterial color={color} roughness={0.45} metalness={color === GOLD ? 0.5 : 0.1} />
          </RoundedBox>
        </group>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------- scenes */
function HeroObjects({ lite }: { lite: boolean }) {
  return (
    <>
      <Floating speed={1}>
        <Laptop position={[0, -0.25, 0.2]} />
      </Floating>
      <Floating speed={1.5}>
        <GradCap position={[1.9, 1.8, 0.4]} scale={0.72} />
      </Floating>
      <Dna position={[-2.6, 0.2, -0.6]} scale={0.66} rotation={[0, 0, 0.32]} />
      <Floating>
        <Stethoscope position={[2.35, -1.25, 0.9]} scale={0.62} rotation={[0, -0.3, -0.15]} />
      </Floating>
      <Floating speed={1.2}>
        <Chart position={[-1.75, 1.7, -0.5]} scale={0.72} rotation={[0, 0.35, 0.04]} />
      </Floating>
      <Floating speed={1.6}>
        <AnswerCard position={[-2.15, -1.35, 0.9]} scale={0.56} rotation={[0, 0.35, -0.14]} />
      </Floating>
      {!lite && (
        <>
          <Floating>
            <AnswerCard position={[2.75, 0.35, -0.7]} scale={0.5} rotation={[0, -0.4, 0.16]} />
          </Floating>
          <Floating speed={1.8}>
            <Molecule position={[0.15, 2.1, -0.9]} scale={0.46} />
          </Floating>
          <Floating speed={2}>
            <Cross position={[-0.95, -1.95, 1.1]} scale={0.6} />
          </Floating>
        </>
      )}
      <Floating speed={2.2}>
        <Shape kind="ring" color="gold" position={[-1, 2.35, 0.2]} scale={0.7} />
      </Floating>
      <Floating speed={1.7}>
        <Shape kind="gem" color="navy" position={[2.85, 1.05, 0.3]} scale={0.72} />
      </Floating>
      <Floating speed={1.9}>
        <Shape kind="pill" color="gold" position={[0.95, -2.05, 1]} scale={0.72} />
      </Floating>
    </>
  );
}

function AboutObjects() {
  return (
    <>
      <Books position={[0, -1.45, 0]} rotation={[0.1, -0.35, 0]} />
      <Floating>
        <GradCap position={[0, -0.6, 0.2]} scale={0.85} spin={0.25} />
      </Floating>
      <Dna position={[-2.15, 0.25, -0.4]} scale={0.72} rotation={[0, 0, 0.2]} />
      <Floating speed={1.6}>
        <Atom position={[1.9, 1.15, 0]} scale={0.85} />
      </Floating>
      <Floating speed={1.4}>
        <Molecule position={[0.05, 1.55, -0.6]} scale={0.62} />
      </Floating>
      <Floating speed={2}>
        <Cross position={[2.2, -0.65, 0.5]} scale={0.7} />
      </Floating>
    </>
  );
}

function CtaObjects() {
  return (
    <Floating speed={1.4}>
      <GradCap position={[0, 0, 0]} scale={1.9} spin={0.45} />
    </Floating>
  );
}

const WIDTH: Record<SceneVariant, number> = { hero: 7.1, about: 5.6, cta: 3.8 };

export default function Scene({ variant, active, lite, pointer, scroll, onReady }: SceneProps) {
  return (
    <Canvas
      dpr={lite ? [1, 1.25] : [1, 1.75]}
      camera={{ position: [0, 0.7, 8.5], fov: 38 }}
      gl={{ antialias: !lite, alpha: true, powerPreference: "high-performance" }}
      frameloop={active ? "always" : "never"}
      resize={{ scroll: false }}
      onCreated={onReady}
    >
      <ambientLight intensity={1.05} />
      <directionalLight position={[3, 5, 6]} intensity={2} />
      <pointLight position={[-4, -1, 3]} intensity={22} color={LIGHT_GOLD} />
      {!lite && (
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.4} position={[0, 3, 4]} scale={[8, 3, 1]} color={WHITE} />
          <Lightformer form="rect" intensity={1.8} position={[-5, 0, 2]} scale={[3, 6, 1]} color={LIGHT_GOLD} />
          <Lightformer form="rect" intensity={1.2} position={[5, 1, 2]} scale={[3, 6, 1]} color="#8FB0E8" />
        </Environment>
      )}

      <Rig pointer={pointer} scroll={scroll} width={WIDTH[variant]}>
        {variant === "hero" ? <HeroObjects lite={lite} /> : variant === "about" ? <AboutObjects /> : <CtaObjects />}
      </Rig>

      <Sparkles count={lite ? 24 : variant === "cta" ? 80 : 60} scale={[8, 5.5, 4]} size={lite ? 2.5 : 3.2} speed={0.35} opacity={0.85} color={variant === "cta" ? LIGHT_GOLD : GOLD} />
    </Canvas>
  );
}
