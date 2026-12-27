"use client";

import { Edges, Environment, Float, Lightformer, RoundedBox, Sparkles } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";

/**
 * 3D hero visual: glass dashboard panels, a DNA helix, an atom, a molecule,
 * a clock and an answer sheet floating in a soft particle field.
 * Everything is built from primitives (no textures, models or fonts to download).
 * Loaded lazily by <HeroStage>; never rendered on the server.
 */

export interface SceneProps {
  /** Stop rendering while the hero is off-screen. */
  active: boolean;
  /** Lighter settings for phones and low-power devices. */
  lite: boolean;
  /** Pointer position in -1..1 (x right, y up), written by <HeroStage>. */
  pointer: RefObject<{ x: number; y: number }>;
  /** Hero scroll progress 0..1, written by GSAP ScrollTrigger. */
  scroll: RefObject<number>;
}

const NAVY = "#102D62";
const ROYAL = "#2457A6";
const TEAL = "#13B5A5";
const ICE = "#d6e5ff";

const damp = (current: number, target: number, k: number) => THREE.MathUtils.lerp(current, target, k);

/* ------------------------------------------------------------------ rig */
/** Moves the whole scene (and camera) gently with the mouse and the page scroll. */
function Rig({ pointer, scroll, children }: Pick<SceneProps, "pointer" | "scroll"> & { children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 3.2);
    const px = THREE.MathUtils.clamp(pointer.current.x, -1, 1);
    const py = THREE.MathUtils.clamp(pointer.current.y, -1, 1);
    const sp = scroll.current;
    const fit = Math.min(1, (state.size.width / state.size.height) * 1.05);

    g.rotation.y = damp(g.rotation.y, px * 0.3 + sp * 0.7, k);
    g.rotation.x = damp(g.rotation.x, -py * 0.18, k);
    g.position.y = damp(g.position.y, sp * 1.6, k);
    g.scale.setScalar(damp(g.scale.x, fit * (1 - sp * 0.12), k));

    const cam = state.camera;
    cam.position.x = damp(cam.position.x, px * 0.55, k);
    cam.position.y = damp(cam.position.y, py * 0.35, k);
    cam.position.z = damp(cam.position.z, 8 + sp * 1.4, k);
    cam.lookAt(0, 0, 0);
  });
  return <group ref={group}>{children}</group>;
}

/* ---------------------------------------------------------- glass panel */
function GlassPanel({
  position,
  rotation = [0, 0, 0],
  size,
  bars,
  phase = 0,
  accent = TEAL,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  size: [number, number];
  bars: number[];
  phase?: number;
  accent?: string;
}) {
  const [w, h] = size;
  const barRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringRef = useRef<THREE.Mesh>(null);
  const base = -h / 2 + 0.34;
  const area = w - 0.9;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    barRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const target = Math.max(0.06, bars[i] * (h - 1.15) * (0.86 + 0.14 * Math.sin(t * 1.3 + i * 0.9)));
      mesh.scale.y += (target - mesh.scale.y) * 0.06;
      mesh.position.y = base + mesh.scale.y / 2;
    });
    if (ringRef.current) ringRef.current.rotation.z = -t * 0.8;
  });

  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={[w, h, 0.1]} radius={0.12} smoothness={4}>
        <meshPhysicalMaterial color={ICE} transparent opacity={0.2} roughness={0.08} metalness={0.15} clearcoat={1} clearcoatRoughness={0.12} depthWrite={false} />
        <Edges threshold={25} color="#9cc0ff" />
      </RoundedBox>

      {/* header line + progress ring */}
      <mesh position={[-w / 2 + 0.75, h / 2 - 0.3, 0.07]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.05, 0.9, 4, 12]} />
        <meshStandardMaterial color={ROYAL} roughness={0.4} />
      </mesh>
      <mesh position={[w / 2 - 0.5, h / 2 - 0.5, 0.07]}>
        <torusGeometry args={[0.2, 0.03, 10, 40]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35} />
      </mesh>
      <mesh ref={ringRef} position={[w / 2 - 0.5, h / 2 - 0.5, 0.08]}>
        <torusGeometry args={[0.2, 0.04, 12, 40, Math.PI * 1.5]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.7} />
      </mesh>

      {/* animated bars */}
      {bars.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          position={[-area / 2 + (i + 0.5) * (area / bars.length), base, 0.08]}
          scale={[1, 0.001, 1]}
        >
          <boxGeometry args={[0.17, 1, 0.07]} />
          <meshStandardMaterial color={i % 2 ? ROYAL : accent} emissive={i % 2 ? ROYAL : accent} emissiveIntensity={0.35} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ DNA */
const DNA_PAIRS = 22;

function Dna({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const spheres = useRef<THREE.InstancedMesh>(null);
  const rungs = useRef<THREE.InstancedMesh>(null);
  const group = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    const s = spheres.current;
    const r = rungs.current;
    if (!s || !r) return;
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    const radius = 0.45;
    for (let i = 0; i < DNA_PAIRS; i++) {
      const y = (i - (DNA_PAIRS - 1) / 2) * 0.2;
      const a = i * 0.55;
      d.rotation.set(0, 0, 0);
      d.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      d.updateMatrix();
      s.setMatrixAt(i * 2, d.matrix);
      s.setColorAt(i * 2, c.set(TEAL));
      d.position.set(-Math.cos(a) * radius, y, -Math.sin(a) * radius);
      d.updateMatrix();
      s.setMatrixAt(i * 2 + 1, d.matrix);
      s.setColorAt(i * 2 + 1, c.set("#6e9bf0"));
      d.position.set(0, y, 0);
      d.rotation.set(0, -a, Math.PI / 2, "YXZ");
      d.updateMatrix();
      r.setMatrixAt(i, d.matrix);
    }
    s.instanceMatrix.needsUpdate = true;
    if (s.instanceColor) s.instanceColor.needsUpdate = true;
    r.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.55;
  });

  return (
    <group position={position} scale={scale} rotation={[0, 0, 0.35]}>
      <group ref={group}>
        <instancedMesh ref={spheres} args={[undefined, undefined, DNA_PAIRS * 2]}>
          <sphereGeometry args={[0.075, 14, 14]} />
          <meshStandardMaterial roughness={0.25} metalness={0.1} />
        </instancedMesh>
        <instancedMesh ref={rungs} args={[undefined, undefined, DNA_PAIRS]}>
          <cylinderGeometry args={[0.016, 0.016, 0.9, 8]} />
          <meshStandardMaterial color="#cfe0ff" roughness={0.4} transparent opacity={0.8} />
        </instancedMesh>
      </group>
    </group>
  );
}

/* ----------------------------------------------------------------- atom */
const ORBITS: [number, number, number][] = [
  [Math.PI / 2.3, 0, 0],
  [Math.PI / 2.3, 0, Math.PI / 3],
  [Math.PI / 2.3, 0, -Math.PI / 3],
];

function Atom({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const electrons = useRef<(THREE.Group | null)[]>([]);
  const nucleus = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    electrons.current.forEach((g, i) => {
      if (g) g.rotation.z = t * (1.1 + i * 0.28) + i * 2;
    });
    if (nucleus.current) nucleus.current.rotation.y = t * 0.6;
  });
  return (
    <group position={position} scale={scale}>
      <mesh ref={nucleus}>
        <icosahedronGeometry args={[0.24, 1]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={0.55} roughness={0.3} flatShading />
      </mesh>
      {ORBITS.map((rot, i) => (
        <group key={i} rotation={rot}>
          <mesh>
            <torusGeometry args={[0.95, 0.008, 8, 96]} />
            <meshBasicMaterial color="#9cc0ff" transparent opacity={0.6} />
          </mesh>
          <group
            ref={(el) => {
              electrons.current[i] = el;
            }}
          >
            <mesh position={[0.95, 0, 0]}>
              <sphereGeometry args={[0.075, 16, 16]} />
              <meshStandardMaterial color="#ffffff" emissive="#7fe3da" emissiveIntensity={1} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------- molecule */
const TETRA = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.78));

function Bond({ to }: { to: THREE.Vector3 }) {
  const { pos, quat, len } = useMemo(() => {
    const length = to.length();
    return {
      len: length,
      pos: to.clone().multiplyScalar(0.5),
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().normalize()),
    };
  }, [to]);
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[0.035, 0.035, len, 10]} />
      <meshStandardMaterial color="#dbe7ff" roughness={0.3} />
    </mesh>
  );
}

function Molecule({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!group.current) return;
    group.current.rotation.y += dt * 0.45;
    group.current.rotation.x += dt * 0.16;
  });
  return (
    <group position={position} scale={scale}>
      <group ref={group}>
        <mesh>
          <sphereGeometry args={[0.3, 24, 24]} />
          <meshStandardMaterial color={ROYAL} roughness={0.25} metalness={0.2} />
        </mesh>
        {TETRA.map((v, i) => (
          <group key={i}>
            <Bond to={v} />
            <mesh position={v}>
              <sphereGeometry args={[0.18, 20, 20]} />
              <meshStandardMaterial color={i % 2 ? "#ffffff" : TEAL} roughness={0.25} emissive={i % 2 ? "#000000" : TEAL} emissiveIntensity={i % 2 ? 0 : 0.3} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- clock */
function Clock({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const minute = useRef<THREE.Group>(null);
  const hour = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (minute.current) minute.current.rotation.z = -t * 1.4;
    if (hour.current) hour.current.rotation.z = -t * 0.12;
    if (body.current) body.current.rotation.y = Math.sin(t * 0.6) * 0.45;
  });
  return (
    <group position={position} scale={scale}>
      <group ref={body}>
        <mesh>
          <torusGeometry args={[0.5, 0.065, 16, 64]} />
          <meshStandardMaterial color={ROYAL} metalness={0.5} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, -0.02]}>
          <circleGeometry args={[0.47, 48]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.9} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.01]} rotation={[0, 0, -a]}>
              <boxGeometry args={[0.02, i % 3 === 0 ? 0.09 : 0.05, 0.01]} />
              <meshBasicMaterial color={NAVY} />
            </mesh>
          );
        })}
        <group ref={hour} position={[0, 0, 0.03]}>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[0.035, 0.28, 0.02]} />
            <meshStandardMaterial color={NAVY} />
          </mesh>
        </group>
        <group ref={minute} position={[0, 0, 0.05]}>
          <mesh position={[0, 0.2, 0]}>
            <boxGeometry args={[0.025, 0.4, 0.02]} />
            <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={0.5} />
          </mesh>
        </group>
        <mesh position={[0, 0, 0.07]}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial color={NAVY} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------------------------------- answer sheet */
const SHEET_FILLED = new Set([1, 6, 8, 11, 14, 19]);

function AnswerSheet({ position, rotation = [0, 0, 0], scale = 1 }: { position: [number, number, number]; rotation?: [number, number, number]; scale?: number }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <RoundedBox args={[1.5, 1.95, 0.06]} radius={0.08} smoothness={4}>
        <meshStandardMaterial color="#f4f8ff" roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.78, 0.04]}>
        <boxGeometry args={[1.1, 0.07, 0.01]} />
        <meshBasicMaterial color={NAVY} />
      </mesh>
      {Array.from({ length: 5 }, (_, row) =>
        Array.from({ length: 4 }, (_, col) => {
          const idx = row * 4 + col;
          const x = -0.45 + col * 0.3;
          const y = 0.42 - row * 0.3;
          return SHEET_FILLED.has(idx) ? (
            <mesh key={idx} position={[x, y, 0.04]}>
              <circleGeometry args={[0.075, 20]} />
              <meshBasicMaterial color={TEAL} />
            </mesh>
          ) : (
            <mesh key={idx} position={[x, y, 0.04]}>
              <ringGeometry args={[0.062, 0.078, 20]} />
              <meshBasicMaterial color={ROYAL} />
            </mesh>
          );
        })
      )}
    </group>
  );
}

/* ---------------------------------------------------------------- scene */
export default function HeroScene({ active, lite, pointer, scroll }: SceneProps) {
  return (
    <Canvas
      dpr={lite ? [1, 1.25] : [1, 1.75]}
      camera={{ position: [0, 0, 8], fov: 38 }}
      gl={{ antialias: !lite, alpha: true, powerPreference: "high-performance" }}
      frameloop={active ? "always" : "never"}
      resize={{ scroll: false }}
    >
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <pointLight position={[-4, -2, 3]} intensity={28} color={TEAL} />
      {!lite && (
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 3, 4]} scale={[8, 3, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={1.6} position={[-5, 0, 2]} scale={[3, 6, 1]} color={TEAL} />
          <Lightformer form="rect" intensity={1.4} position={[5, 1, 2]} scale={[3, 6, 1]} color="#6e9bf0" />
        </Environment>
      )}

      <Rig pointer={pointer} scroll={scroll}>
        <Float speed={1.1} rotationIntensity={0.15} floatIntensity={0.5}>
          <GlassPanel position={[0.55, 0.15, -1.3]} rotation={[0.05, -0.32, 0.02]} size={[3.5, 2.4]} bars={[0.45, 0.75, 0.6, 0.95, 0.7, 0.85]} />
        </Float>
        <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.7}>
          <GlassPanel position={[-1.35, -1.9, -0.3]} rotation={[0, 0.35, -0.03]} size={[2.1, 1.35]} bars={[0.6, 0.4, 0.8, 0.55]} phase={1.7} accent="#6e9bf0" />
        </Float>
        <Float speed={1.2} rotationIntensity={0.3} floatIntensity={0.6}>
          <AnswerSheet position={[2.05, -0.15, 0.4]} rotation={[0.05, -0.35, 0.12]} scale={0.78} />
        </Float>
        <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.8}>
          <Atom position={[2.4, 1.75, -0.2]} scale={0.7} />
        </Float>
        <Float speed={1.3} rotationIntensity={0.2} floatIntensity={0.7}>
          <Molecule position={[2.55, -1.65, 0]} scale={0.85} />
        </Float>
        <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.6}>
          <Clock position={[-1.7, 2.05, 0.3]} scale={0.55} />
        </Float>
        <Dna position={[-2.7, 0.2, -0.5]} scale={0.62} />
      </Rig>

      <Sparkles count={lite ? 26 : 70} scale={[10, 7, 5]} size={lite ? 2 : 2.4} speed={0.35} opacity={0.8} color="#8fe9df" />
    </Canvas>
  );
}
