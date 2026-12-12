'use client';

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import type { RepoSummary } from '@/lib/github/types';

interface ProjectMap3DSceneProps {
  repos: RepoSummary[];
  selectedFullName: string | null;
  onSelectRepo: (repo: RepoSummary) => void;
  focusTrigger: number;
  resetTrigger: number;
  autoRotate: boolean;
  reducedMotion: boolean;
}

interface PositionedRepo {
  repo: RepoSummary;
  position: [number, number, number];
  orbitRadius: number;
  scale: number;
}

function computeRepoPositions(repos: RepoSummary[]): PositionedRepo[] {
  const count = repos.length;
  if (count === 0) return [];

  return repos.map((repo, index) => {
    const scale = 0.62 + repo.activityScore * 0.65;

    if (count === 1) {
      return { repo, position: [4.6, 0.7, 0.8], orbitRadius: 4.7, scale };
    }
    if (count === 2) {
      const coords: [number, number, number][] = [
        [-4.5, 0.85, 1.5],
        [3.0, -0.55, 3.2],
      ];
      const pos = coords[index];
      return {
        repo,
        position: pos,
        orbitRadius: Math.hypot(pos[0], pos[2]),
        scale,
      };
    }

    // Golden-angle 3D orbital constellation that scales cleanly from 3 to 100+ repos
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const angle = index * goldenAngle + 0.55;
    const tier = Math.floor(index / 6);
    const orbitRadius = 4.5 + tier * 2.4 + (index % 3) * 0.7;
    const y = Math.sin(index * 1.45) * 1.65 + (index % 2 === 0 ? 0.35 : -0.35);

    return {
      repo,
      position: [Math.cos(angle) * orbitRadius, y, Math.sin(angle) * orbitRadius],
      orbitRadius,
      scale,
    };
  });
}

function createCirclePoints(radius: number, segments = 96, y = 0): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
  }
  return pts;
}

function AmbientParticles({ reducedMotion }: { reducedMotion: boolean }) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const count = 260;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      // Deterministic pseudo-random spread for consistent rendering
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 24634.6345;
      const s3 = Math.sin(i * 39.425) * 18392.2314;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      const radius = 6 + r1 * 18;
      const theta = r2 * Math.PI * 2;
      const y = (r3 - 0.5) * 11;

      arr[i * 3] = Math.cos(theta) * radius;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(theta) * radius;
    }
    return arr;
  }, []);

  useFrame((_, delta) => {
    if (reducedMotion || !pointsRef.current) return;
    pointsRef.current.rotation.y += delta * 0.018;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#38bdf8"
        size={0.075}
        transparent
        opacity={0.45}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

function HolographicGrid() {
  const rings = useMemo(
    () => [3.2, 5.4, 7.8, 10.4, 13.2].map((r) => ({ r, pts: createCirclePoints(r, 96, -2.5) })),
    [],
  );

  const spokes = useMemo(() => {
    const lines: [number, number, number][][] = [];
    for (let i = 0; i < 8; i += 1) {
      const theta = (i / 8) * Math.PI * 2;
      lines.push([
        [Math.cos(theta) * 1.4, -2.5, Math.sin(theta) * 1.4],
        [Math.cos(theta) * 13.4, -2.5, Math.sin(theta) * 13.4],
      ]);
    }
    return lines;
  }, []);

  return (
    <group>
      {rings.map((ring) => (
        <Line
          key={ring.r}
          points={ring.pts}
          color="#00e5ff"
          lineWidth={0.8}
          transparent
          opacity={0.18}
        />
      ))}
      {spokes.map((pts, idx) => (
        <Line
          key={idx}
          points={pts}
          color="#0ea5e9"
          lineWidth={0.6}
          transparent
          opacity={0.13}
        />
      ))}
    </group>
  );
}

function TabletRxCore({ reducedMotion }: { reducedMotion: boolean }) {
  const outerRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    if (outerRef.current) {
      outerRef.current.rotation.y += delta * 0.28;
      outerRef.current.rotation.x += delta * 0.12;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.35;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z -= delta * 0.25;
      ring2Ref.current.rotation.y += delta * 0.18;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Bright arc-reactor core */}
      <mesh>
        <icosahedronGeometry args={[0.58, 1]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={2.1}
          roughness={0.2}
          metalness={0.5}
          toneMapped={false}
        />
      </mesh>

      {/* Holographic wireframe shield */}
      <mesh ref={outerRef}>
        <icosahedronGeometry args={[1.08, 1]} />
        <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.5} />
      </mesh>

      {/* Counter-rotating orbital rings */}
      <mesh ref={ring1Ref} rotation={[Math.PI / 2.4, 0.2, 0]}>
        <torusGeometry args={[1.55, 0.018, 12, 72]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.75} toneMapped={false} />
      </mesh>
      <mesh ref={ring2Ref} rotation={[-Math.PI / 3, 0.6, 0]}>
        <torusGeometry args={[1.95, 0.012, 12, 72]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} />
      </mesh>

      <Html position={[0, -1.75, 0]} center distanceFactor={13} zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded-sm border border-cyan-400/45 bg-[#020a16]/85 px-2.5 py-1 text-center font-hud-mono shadow-[0_0_16px_rgba(0,229,255,0.22)]">
          <div className="text-[9px] font-bold tracking-[0.22em] text-cyan-200 uppercase">
            TABLETRX CORE
          </div>
          <div className="text-[8px] tracking-widest text-cyan-500/80 uppercase">
            TABWYN COMMAND
          </div>
        </div>
      </Html>
    </group>
  );
}

interface RepoNode3DProps {
  item: PositionedRepo;
  selected: boolean;
  onSelect: (repo: RepoSummary) => void;
  reducedMotion: boolean;
}

function RepoNode3D({ item, selected, onSelect, reducedMotion }: RepoNode3DProps) {
  const { repo, position, scale } = item;
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const wireRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const ciMeta = getCiMeta(repo.ciStatus);
  const baseEmissive = 1.0 + repo.activityScore * 1.4;
  const emissiveIntensity = selected ? baseEmissive + 1.1 : hovered ? baseEmissive + 0.65 : baseEmissive;

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const recentActivity = repo.activityScore >= 0.55 || Boolean(repo.pushedAt && Date.now() - Date.parse(repo.pushedAt) < 1000 * 60 * 60 * 72);
  const ciFailing = repo.ciStatus === 'failure';

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const activityBoost = recentActivity ? 1.55 : 1;
    const failBoost = ciFailing ? 1.8 : 1;
    if (wireRef.current) {
      wireRef.current.rotation.y += delta * (selected ? 0.7 : 0.35) * activityBoost;
      wireRef.current.rotation.x += delta * 0.16 * activityBoost;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= delta * (selected ? 0.9 : 0.4) * failBoost;
      const pulse = ciFailing
        ? 0.55 + Math.sin(state.clock.elapsedTime * 6) * 0.45
        : recentActivity
          ? 0.7 + Math.sin(state.clock.elapsedTime * 3.2 + position[0]) * 0.3
          : 1;
      ringRef.current.scale.setScalar(pulse);
    }
    if (groupRef.current) {
      const bobAmp = recentActivity ? 0.2 : 0.12;
      const bob = Math.sin(state.clock.elapsedTime * (recentActivity ? 2.1 : 1.2) + position[0]) * bobAmp;
      groupRef.current.position.y = position[1] + bob;
      if (ciFailing) {
        const shake = Math.sin(state.clock.elapsedTime * 18) * 0.015;
        groupRef.current.position.x = position[0] + shake;
      } else {
        groupRef.current.position.x = position[0];
      }
    }
  });

  const orbitTrack = useMemo(
    () => createCirclePoints(item.orbitRadius, 80, position[1]),
    [item.orbitRadius, position],
  );

  return (
    <group>
      {/* Faint orbital track */}
      <Line
        points={orbitTrack}
        color={selected ? '#00e5ff' : ciMeta.hex}
        lineWidth={selected ? 1.1 : 0.55}
        transparent
        opacity={selected ? 0.35 : 0.13}
      />

      {/* Holographic energy tether from core to repo node */}
      <Line
        points={[
          [0, 0, 0],
          position,
        ]}
        color={selected || hovered ? '#00e5ff' : ciMeta.hex}
        lineWidth={selected ? 1.8 : 0.95}
        transparent
        opacity={selected ? 0.78 : hovered ? 0.55 : 0.28}
      />

      {/* Interactive 3D Repo Node */}
      <group ref={groupRef} position={position}>
        {/* Glowing activity-scaled core */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelect(repo);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <octahedronGeometry args={[0.48 * scale, 1]} />
          <meshStandardMaterial
            color={ciMeta.hex}
            emissive={ciMeta.emissiveHex}
            emissiveIntensity={emissiveIntensity}
            roughness={0.2}
            metalness={0.4}
            toneMapped={false}
          />
        </mesh>

        {/* Outer holographic wireframe cage */}
        <mesh ref={wireRef}>
          <icosahedronGeometry args={[0.78 * scale, 0]} />
          <meshBasicMaterial
            color={selected ? '#dff6ff' : ciMeta.emissiveHex}
            wireframe
            transparent
            opacity={selected ? 0.85 : hovered ? 0.65 : 0.4}
          />
        </mesh>

        {/* Orbital telemetry halo */}
        <mesh ref={ringRef} rotation={[Math.PI / 2.2, 0.25, 0]}>
          <torusGeometry args={[1.05 * scale, selected ? 0.026 : 0.015, 12, 48]} />
          <meshBasicMaterial
            color={selected ? '#00e5ff' : ciMeta.hex}
            transparent
            opacity={selected ? 0.95 : hovered ? 0.75 : 0.45}
            toneMapped={false}
          />
        </mesh>

        {/* Holographic floating data plate */}
        <Html position={[0, 1.15 * scale + 0.3, 0]} center distanceFactor={13} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={() => onSelect(repo)}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`cursor-pointer select-none whitespace-nowrap rounded-sm border px-2.5 py-1.5 text-left font-hud-mono transition ${
              selected
                ? 'border-cyan-300 bg-[#041830]/95 shadow-[0_0_24px_rgba(0,229,255,0.45)]'
                : hovered
                  ? 'border-cyan-400/75 bg-[#031326]/90 shadow-[0_0_16px_rgba(0,229,255,0.3)]'
                  : 'border-cyan-500/35 bg-[#020b18]/85 hover:border-cyan-300'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${ciMeta.dotClass}`} />
              <span className="text-[11px] font-semibold tracking-wide text-cyan-50">
                {repo.name}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-3 text-[9px] text-slate-300">
              <span className="text-cyan-300/90">{repo.language || 'TEXT'}</span>
              <span>{formatRelativeTime(repo.pushedAt)}</span>
            </div>
          </button>
        </Html>
      </group>
    </group>
  );
}

interface CameraRigProps {
  targetPosition: [number, number, number] | null;
  focusTrigger: number;
  resetTrigger: number;
  autoRotate: boolean;
  reducedMotion: boolean;
}

function CameraRig({
  targetPosition,
  focusTrigger,
  resetTrigger,
  autoRotate,
  reducedMotion,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const desiredCamPos = useRef<THREE.Vector3 | null>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);

  // Smoothly focus selected node when clicked or focused
  useEffect(() => {
    if (!targetPosition || focusTrigger === 0) return;
    const target = new THREE.Vector3(...targetPosition);
    const dir = target.clone().normalize();
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    const camPos = target
      .clone()
      .add(dir.multiplyScalar(4.4))
      .add(new THREE.Vector3(0, 1.85, 2.2));

    if (reducedMotion) {
      camera.position.copy(camPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(target);
        controlsRef.current.update();
      }
      desiredCamPos.current = null;
      desiredTarget.current = null;
    } else {
      desiredCamPos.current = camPos;
      desiredTarget.current = target;
    }
  }, [targetPosition, focusTrigger, camera, reducedMotion]);

  // Reset camera to full constellation panorama
  useEffect(() => {
    if (resetTrigger === 0) return;
    const defaultPos = new THREE.Vector3(0, 4.6, 12.2);
    const defaultTarget = new THREE.Vector3(0, 0, 0);

    if (reducedMotion) {
      camera.position.copy(defaultPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(defaultTarget);
        controlsRef.current.update();
      }
      desiredCamPos.current = null;
      desiredTarget.current = null;
    } else {
      desiredCamPos.current = defaultPos;
      desiredTarget.current = defaultTarget;
    }
  }, [resetTrigger, camera, reducedMotion]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;
    if (desiredCamPos.current && desiredTarget.current) {
      const alpha = 1 - Math.exp(-delta * 4.5);
      camera.position.lerp(desiredCamPos.current, alpha);
      controlsRef.current.target.lerp(desiredTarget.current, alpha);

      if (
        camera.position.distanceTo(desiredCamPos.current) < 0.06 &&
        controlsRef.current.target.distanceTo(desiredTarget.current) < 0.06
      ) {
        desiredCamPos.current = null;
        desiredTarget.current = null;
      }
    }
    controlsRef.current.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.07}
      autoRotate={autoRotate && !reducedMotion}
      autoRotateSpeed={0.55}
      minDistance={3.2}
      maxDistance={26}
      maxPolarAngle={Math.PI * 0.82}
      onStart={() => {
        // Yield camera control back immediately when operator grabs orbit
        desiredCamPos.current = null;
        desiredTarget.current = null;
      }}
    />
  );
}

class PostProcessingBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export function ProjectMap3DScene({
  repos,
  selectedFullName,
  onSelectRepo,
  focusTrigger,
  resetTrigger,
  autoRotate,
  reducedMotion,
}: ProjectMap3DSceneProps) {
  const positioned = useMemo(() => computeRepoPositions(repos), [repos]);

  const selectedPosition = useMemo(() => {
    const match = positioned.find((p) => p.repo.fullName === selectedFullName);
    return match ? match.position : null;
  }, [positioned, selectedFullName]);

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 4.6, 12.2], fov: 46, near: 0.1, far: 120 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      className="h-full w-full"
    >
      <color attach="background" args={['#02070f']} />
      <fog attach="fog" args={['#02070f', 16, 44]} />

      <ambientLight intensity={0.45} color="#7dd3fc" />
      <pointLight position={[0, 6, 4]} intensity={2.4} color="#00e5ff" />
      <pointLight position={[-8, -3, -6]} intensity={1.2} color="#0ea5e9" />

      <AmbientParticles reducedMotion={reducedMotion} />
      <HolographicGrid />
      <TabletRxCore reducedMotion={reducedMotion} />

      {positioned.map((item) => (
        <RepoNode3D
          key={item.repo.id}
          item={item}
          selected={item.repo.fullName === selectedFullName}
          onSelect={onSelectRepo}
          reducedMotion={reducedMotion}
        />
      ))}

      <CameraRig
        targetPosition={selectedPosition}
        focusTrigger={focusTrigger}
        resetTrigger={resetTrigger}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
      />

      <PostProcessingBoundary>
        <EffectComposer multisampling={0}>
          <Bloom
            luminanceThreshold={0.5}
            mipmapBlur
            intensity={0.95}
            radius={0.68}
          />
        </EffectComposer>
      </PostProcessingBoundary>
    </Canvas>
  );
}
