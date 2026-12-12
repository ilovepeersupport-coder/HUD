'use client';

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import { botAccentHex, listBots, type HudBot } from '@/lib/bots';
import type { DeploymentsOverviewResponse, VercelProjectSummary } from '@/lib/deployments/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import type { CiState, RepoSummary } from '@/lib/github/types';
import type { MapPulseEvent } from './ProjectMap3D';

function matchVercelProject(
  repo: RepoSummary,
  projects: VercelProjectSummary[],
): VercelProjectSummary | null {
  const name = repo.name.toLowerCase();
  const exact = projects.find((p) => p.name.toLowerCase() === name);
  if (exact) return exact;
  return (
    projects.find(
      (p) => p.name.toLowerCase().includes(name) || name.includes(p.name.toLowerCase()),
    ) ?? null
  );
}

interface ProjectMap3DSceneProps {
  repos: RepoSummary[];
  selectedFullName: string | null;
  onSelectRepo: (repo: RepoSummary) => void;
  focusTrigger: number;
  resetTrigger: number;
  autoRotate: boolean;
  reducedMotion: boolean;
  focusMode?: boolean;
  deployOverview?: DeploymentsOverviewResponse | null;
  missions?: JarvisCommandRecord[];
  onSelectBot?: (name: string) => void;
  pulseQueue?: MapPulseEvent[];
  onPulseConsumed?: (ids: string[]) => void;
  onMinimapSync?: (
    dots: Array<{ id: number; nx: number; nz: number; selected: boolean; ci: string }>,
  ) => void;
  idleTourHighlightIndex?: number;
}

export interface PositionedRepo {
  repo: RepoSummary;
  position: [number, number, number];
  orbitRadius: number;
  scale: number;
  nodeKey: string;
  health: CiState;
}

interface InfraNode {
  key: string;
  label: string;
  kind: 'vercel' | 'cloudflare' | 'domain';
  position: [number, number, number];
  subtitle?: string;
}

interface MapEdge {
  key: string;
  from: [number, number, number];
  to: [number, number, number];
  fromKey: string;
  toKey: string;
  color: string;
}

function resolveRepoHealth(repo: RepoSummary, vercel: VercelProjectSummary | null): CiState {
  let state = repo.ciStatus;
  const dep = vercel?.latestProduction?.state?.toUpperCase() ?? null;
  if (dep === 'ERROR') {
    return state === 'neutral' || state === 'success' ? 'failure' : state;
  }
  if (dep === 'BUILDING' || dep === 'QUEUED' || dep === 'INITIALIZING') {
    if (state === 'success' || state === 'neutral') return 'pending';
  }
  if (dep === 'READY' && state === 'neutral') return 'success';
  return state;
}

function activityScale(repo: RepoSummary): number {
  const base = 0.62 + repo.activityScore * 0.65;
  const issueBoost = 1 + Math.min(repo.openIssuesCount, 24) * 0.012;
  const starBoost = 1 + Math.min(repo.stargazersCount, 40) * 0.004;
  return base * issueBoost * starBoost;
}

function computeRepoPositions(
  repos: RepoSummary[],
  deployOverview: DeploymentsOverviewResponse | null | undefined,
): PositionedRepo[] {
  const projects = deployOverview?.vercel.projects ?? [];
  const count = repos.length;
  if (count === 0) return [];

  return repos.map((repo, index) => {
    const scale = activityScale(repo);
    const vercel = matchVercelProject(repo, projects);
    const health = resolveRepoHealth(repo, vercel);

    if (count === 1) {
      return {
        repo,
        position: [4.6, 0.7, 0.8],
        orbitRadius: 4.7,
        scale,
        nodeKey: `repo:${repo.name.toLowerCase()}`,
        health,
      };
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
        nodeKey: `repo:${repo.name.toLowerCase()}`,
        health,
      };
    }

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
      nodeKey: `repo:${repo.name.toLowerCase()}`,
      health,
    };
  });
}

function computeInfraNodes(
  repos: RepoSummary[],
  positioned: PositionedRepo[],
  overview: DeploymentsOverviewResponse | null | undefined,
): { nodes: InfraNode[]; edges: MapEdge[] } {
  if (!overview) return { nodes: [], edges: [] };

  const nodes: InfraNode[] = [];
  const edges: MapEdge[] = [];
  const projects = overview.vercel.projects ?? [];
  const zones = overview.cloudflare.zones ?? [];
  const posByRepo = new Map(positioned.map((p) => [p.repo.fullName, p.position]));
  const linkedProjects = new Set<string>();

  projects.forEach((project, idx) => {
    const repo = repos.find((r) => matchVercelProject(r, [project]));
    const angle = (idx / Math.max(projects.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const position: [number, number, number] = [
      Math.cos(angle) * 15.5,
      0.4 + (idx % 2) * 0.5,
      Math.sin(angle) * 15.5,
    ];
    nodes.push({
      key: `vercel:${project.name.toLowerCase()}`,
      label: project.name,
      kind: 'vercel',
      position,
      subtitle: project.framework ?? 'Vercel',
    });

    if (repo) {
      linkedProjects.add(project.id);
      const from = posByRepo.get(repo.fullName);
      if (from) {
        edges.push({
          key: `${repo.fullName}->${project.id}`,
          from,
          to: position,
          fromKey: `repo:${repo.name.toLowerCase()}`,
          toKey: `vercel:${project.name.toLowerCase()}`,
          color: '#a78bfa',
        });
      }
    }
  });

  zones.slice(0, 8).forEach((zone, idx) => {
    const angle = (idx / Math.max(zones.length, 1)) * Math.PI * 2 + 0.3;
    const position: [number, number, number] = [
      Math.cos(angle) * 17.8,
      -0.6,
      Math.sin(angle) * 17.8,
    ];
    nodes.push({
      key: `cf:${zone.name.toLowerCase()}`,
      label: zone.name,
      kind: 'cloudflare',
      position,
      subtitle: zone.plan ?? 'Zone',
    });

    const repo = repos.find(
      (r) =>
        zone.name.toLowerCase().includes(r.name.toLowerCase()) ||
        r.name.toLowerCase().includes(zone.name.split('.')[0].toLowerCase()),
    );
    if (repo) {
      const from = posByRepo.get(repo.fullName);
      if (from) {
        edges.push({
          key: `${repo.fullName}->cf:${zone.id}`,
          from,
          to: position,
          fromKey: `repo:${repo.name.toLowerCase()}`,
          toKey: `cf:${zone.name.toLowerCase()}`,
          color: '#f59e0b',
        });
      }
    }

    const vercel = projects.find((p) => p.productionUrl?.includes(zone.name));
    if (vercel) {
      const vercelNode = nodes.find((n) => n.key === `vercel:${vercel.name.toLowerCase()}`);
      if (vercelNode) {
        edges.push({
          key: `vercel:${vercel.id}->cf:${zone.id}`,
          from: vercelNode.position,
          to: position,
          fromKey: `vercel:${vercel.name.toLowerCase()}`,
          toKey: `cf:${zone.name.toLowerCase()}`,
          color: '#38bdf8',
        });
      }
    }
  });

  void linkedProjects;
  return { nodes, edges };
}

function createCirclePoints(radius: number, segments = 96, y = 0): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
  }
  return pts;
}

function botIsWorking(bot: HudBot, missions: JarvisCommandRecord[]): boolean {
  return missions.some(
    (cmd) =>
      (cmd.targetBot === bot.name || cmd.bot === bot.name) &&
      (cmd.missionStatus === 'working' ||
        cmd.missionStatus === 'queued' ||
        cmd.status === 'sent' ||
        cmd.status === 'received'),
  );
}

function AmbientParticles({ reducedMotion }: { reducedMotion: boolean }) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const count = 220;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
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
        size={0.07}
        transparent
        opacity={0.4}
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
        <Line key={ring.r} points={ring.pts} color="#00e5ff" lineWidth={0.8} transparent opacity={0.16} />
      ))}
      {spokes.map((pts, idx) => (
        <Line key={idx} points={pts} color="#0ea5e9" lineWidth={0.6} transparent opacity={0.11} />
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
    if (ring1Ref.current) ring1Ref.current.rotation.z += delta * 0.35;
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z -= delta * 0.25;
      ring2Ref.current.rotation.y += delta * 0.18;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh>
        <icosahedronGeometry args={[0.58, 1]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={2}
          roughness={0.2}
          metalness={0.5}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={outerRef}>
        <icosahedronGeometry args={[1.08, 1]} />
        <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh ref={ring1Ref} rotation={[Math.PI / 2.4, 0.2, 0]}>
        <torusGeometry args={[1.55, 0.018, 12, 72]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.7} toneMapped={false} />
      </mesh>
      <mesh ref={ring2Ref} rotation={[-Math.PI / 3, 0.6, 0]}>
        <torusGeometry args={[1.95, 0.012, 12, 72]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

function EdgePulse({
  edge,
  speed,
  color,
}: {
  edge: MapEdge;
  speed: number;
  color: string;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const from = useMemo(() => new THREE.Vector3(...edge.from), [edge.from]);
  const to = useMemo(() => new THREE.Vector3(...edge.to), [edge.to]);
  const progress = useRef(Math.random());

  useFrame((_, delta) => {
    if (!ref.current) return;
    progress.current = (progress.current + delta * speed) % 1;
    ref.current.position.lerpVectors(from, to, progress.current);
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.09, 10, 10]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

function InfraNode3D({ node, dimmed }: { node: InfraNode; dimmed: boolean }) {
  const color = node.kind === 'vercel' ? '#a78bfa' : '#fbbf24';
  return (
    <group position={node.position}>
      <mesh>
        <boxGeometry args={[0.55, 0.55, 0.55]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={dimmed ? 0.35 : 0.9}
          transparent
          opacity={dimmed ? 0.35 : 0.95}
          toneMapped={false}
        />
      </mesh>
      <Html position={[0, 0.75, 0]} center distanceFactor={16} zIndexRange={[15, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-sm border px-2 py-0.5 font-hud-mono text-[8px] ${
            dimmed ? 'opacity-40' : 'opacity-90'
          } border-violet-400/40 bg-[#0a0618]/88 text-violet-100`}
        >
          {node.label}
        </div>
      </Html>
    </group>
  );
}

interface RepoNode3DProps {
  item: PositionedRepo;
  selected: boolean;
  dimmed: boolean;
  tourHighlight: boolean;
  onSelect: (repo: RepoSummary) => void;
  reducedMotion: boolean;
}

function RepoNode3D({
  item,
  selected,
  dimmed,
  tourHighlight,
  onSelect,
  reducedMotion,
}: RepoNode3DProps) {
  const { repo, position, scale, health } = item;
  const [hovered, setHovered] = useState(false);
  const [showLabel, setShowLabel] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const wireRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();

  const ciMeta = getCiMeta(health);
  const important = repo.activityScore >= 0.72;
  const baseEmissive = (1.0 + repo.activityScore * 1.4) * (dimmed ? 0.45 : 1);
  const emissiveIntensity = selected
    ? baseEmissive + 1.1
    : hovered || tourHighlight
      ? baseEmissive + 0.65
      : baseEmissive;

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const recentActivity =
    repo.activityScore >= 0.55 ||
    Boolean(repo.pushedAt && Date.now() - Date.parse(repo.pushedAt) < 1000 * 60 * 60 * 72);
  const ciFailing = health === 'failure';

  useFrame((state, delta) => {
    const worldPos = new THREE.Vector3(...position);
    if (groupRef.current) {
      groupRef.current.getWorldPosition(worldPos);
    }
    const dist = camera.position.distanceTo(worldPos);
    setShowLabel(dist < 14 || selected || important || hovered);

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
      groupRef.current.position.x = position[0] + (ciFailing ? Math.sin(state.clock.elapsedTime * 18) * 0.015 : 0);
      groupRef.current.position.z = position[2];
    }
  });

  const orbitTrack = useMemo(
    () => createCirclePoints(item.orbitRadius, 80, position[1]),
    [item.orbitRadius, position],
  );

  const rootOpacity = dimmed ? 0.22 : 1;

  return (
    <group>
      <Line
        points={orbitTrack}
        color={selected ? '#00e5ff' : ciMeta.hex}
        lineWidth={selected ? 1.1 : 0.55}
        transparent
        opacity={(selected ? 0.35 : 0.13) * rootOpacity}
      />

      <Line
        points={[
          [0, 0, 0],
          position,
        ]}
        color={selected || hovered ? '#00e5ff' : ciMeta.hex}
        lineWidth={selected ? 1.8 : 0.95}
        transparent
        opacity={(selected ? 0.78 : hovered ? 0.55 : 0.28) * rootOpacity}
      />

      <group ref={groupRef} position={position}>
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
            transparent={dimmed}
            opacity={dimmed ? 0.35 : 1}
          />
        </mesh>

        <mesh ref={wireRef}>
          <icosahedronGeometry args={[0.78 * scale, 0]} />
          <meshBasicMaterial
            color={selected ? '#dff6ff' : ciMeta.emissiveHex}
            wireframe
            transparent
            opacity={(selected ? 0.85 : hovered ? 0.65 : 0.4) * rootOpacity}
          />
        </mesh>

        <mesh ref={ringRef} rotation={[Math.PI / 2.2, 0.25, 0]}>
          <torusGeometry args={[1.05 * scale, selected ? 0.026 : 0.015, 12, 48]} />
          <meshBasicMaterial
            color={selected || tourHighlight ? '#00e5ff' : ciMeta.hex}
            transparent
            opacity={(selected ? 0.95 : hovered ? 0.75 : 0.45) * rootOpacity}
            toneMapped={false}
          />
        </mesh>

        {hovered && (
          <Html position={[0, 1.35 * scale, 0]} center distanceFactor={14} zIndexRange={[30, 0]}>
            <div className="pointer-events-none w-[200px] select-none rounded-sm border border-cyan-400/50 bg-[#020a16]/92 p-2 font-hud-mono text-[9px] text-cyan-100 shadow-[0_0_16px_rgba(0,229,255,0.25)]">
              <div className="font-semibold text-cyan-50">{repo.name}</div>
              <div className="mt-1 text-slate-400">{repo.language || '—'} · {ciMeta.shortLabel}</div>
              <div className="mt-0.5 text-slate-500">Pushed {formatRelativeTime(repo.pushedAt)}</div>
            </div>
          </Html>
        )}

        {showLabel && (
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
                    ? 'border-cyan-400/75 bg-[#031326]/90'
                    : 'border-cyan-500/35 bg-[#020b18]/85 hover:border-cyan-300'
              } ${dimmed ? 'opacity-50' : ''}`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${ciMeta.dotClass}`} />
                <span className="text-[11px] font-semibold tracking-wide text-cyan-50">{repo.name}</span>
              </div>
            </button>
          </Html>
        )}
      </group>
    </group>
  );
}

function CrewBotNode({
  bot,
  angle,
  working,
  reducedMotion,
  onSelect,
}: {
  bot: HudBot;
  angle: number;
  working: boolean;
  reducedMotion: boolean;
  onSelect?: (name: string) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const radius = 3.35;
  const color = botAccentHex(bot.accent);

  useFrame((state, delta) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    const orbit = angle + (reducedMotion ? 0 : t * 0.22);
    ref.current.position.set(Math.cos(orbit) * radius, Math.sin(orbit * 2) * 0.15, Math.sin(orbit) * radius);
    if (working && !reducedMotion) {
      const s = 1 + Math.sin(t * 8) * 0.12;
      ref.current.scale.setScalar(s);
    }
  });

  return (
    <group ref={ref}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.(bot.name);
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={working ? 2.2 : 0.85}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function CrewRing({
  missions,
  reducedMotion,
  onSelectBot,
}: {
  missions: JarvisCommandRecord[];
  reducedMotion: boolean;
  onSelectBot?: (name: string) => void;
}) {
  const bots = useMemo(() => listBots().slice(0, 12), []);

  return (
    <group>
      <Line points={createCirclePoints(3.35, 64, 0.05)} color="#22d3ee" lineWidth={0.5} transparent opacity={0.2} />
      {bots.map((bot, idx) => (
        <CrewBotNode
          key={bot.name}
          bot={bot}
          angle={(idx / bots.length) * Math.PI * 2}
          working={botIsWorking(bot, missions)}
          reducedMotion={reducedMotion}
          onSelect={onSelectBot}
        />
      ))}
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

  useEffect(() => {
    if (!targetPosition || focusTrigger === 0) return;
    const target = new THREE.Vector3(...targetPosition);
    const dir = target.clone().normalize();
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    const camPos = target.clone().add(dir.multiplyScalar(4.4)).add(new THREE.Vector3(0, 1.85, 2.2));

    if (reducedMotion) {
      camera.position.copy(camPos);
      controlsRef.current?.target.copy(target);
      controlsRef.current?.update();
      desiredCamPos.current = null;
      desiredTarget.current = null;
    } else {
      desiredCamPos.current = camPos;
      desiredTarget.current = target;
    }
  }, [targetPosition, focusTrigger, camera, reducedMotion]);

  useEffect(() => {
    if (resetTrigger === 0) return;
    const defaultPos = new THREE.Vector3(0, 4.6, 12.2);
    const defaultTarget = new THREE.Vector3(0, 0, 0);

    if (reducedMotion) {
      camera.position.copy(defaultPos);
      controlsRef.current?.target.copy(defaultTarget);
      controlsRef.current?.update();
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
      maxDistance={28}
      maxPolarAngle={Math.PI * 0.82}
      onStart={() => {
        desiredCamPos.current = null;
        desiredTarget.current = null;
      }}
    />
  );
}

class PostProcessingBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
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

function SceneInner({
  repos,
  selectedFullName,
  onSelectRepo,
  focusTrigger,
  resetTrigger,
  autoRotate,
  reducedMotion,
  focusMode,
  deployOverview,
  missions,
  onSelectBot,
  pulseQueue,
  onPulseConsumed,
  onMinimapSync,
  idleTourHighlightIndex,
}: ProjectMap3DSceneProps) {
  const positioned = useMemo(
    () => computeRepoPositions(repos, deployOverview),
    [repos, deployOverview],
  );

  const { nodes: infraNodes, edges } = useMemo(
    () => computeInfraNodes(repos, positioned, deployOverview),
    [repos, positioned, deployOverview],
  );

  const selectedPosition = useMemo(() => {
    const match = positioned.find((p) => p.repo.fullName === selectedFullName);
    return match ? match.position : null;
  }, [positioned, selectedFullName]);

  const connectedRepoKeys = useMemo(() => {
    if (!selectedFullName || !focusMode) return null;
    const selected = positioned.find((p) => p.repo.fullName === selectedFullName);
    if (!selected) return new Set<string>();
    const keys = new Set<string>([selected.nodeKey]);
    for (const edge of edges) {
      if (edge.fromKey === selected.nodeKey) keys.add(edge.toKey);
      if (edge.toKey === selected.nodeKey) keys.add(edge.fromKey);
    }
    return keys;
  }, [selectedFullName, focusMode, positioned, edges]);

  useEffect(() => {
    if (!onMinimapSync) return;
    const maxR = 16;
    onMinimapSync(
      positioned.map((p) => ({
        id: p.repo.id,
        nx: THREE.MathUtils.clamp(p.position[0] / maxR, -1, 1),
        nz: THREE.MathUtils.clamp(p.position[2] / maxR, -1, 1),
        selected: p.repo.fullName === selectedFullName,
        ci: p.health,
      })),
    );
  }, [positioned, selectedFullName, onMinimapSync]);

  const activePulses = useMemo(() => {
    if (!pulseQueue?.length) return [];
    return pulseQueue.slice(-12);
  }, [pulseQueue]);

  useEffect(() => {
    if (!activePulses.length || !onPulseConsumed) return;
    const timer = window.setTimeout(() => {
      onPulseConsumed(activePulses.map((p) => p.id));
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [activePulses, onPulseConsumed]);

  const pulseEdges = useMemo(() => {
    const resolved: MapEdge[] = [];
    for (const pulse of activePulses) {
      const match = edges.find((e) => e.fromKey === pulse.fromKey && e.toKey === pulse.toKey);
      if (match) {
        resolved.push(match);
        continue;
      }
      if (pulse.toKey === 'core') {
        const repo = positioned.find((p) => p.nodeKey === pulse.fromKey);
        if (repo) {
          resolved.push({
            key: `core-${pulse.id}`,
            from: repo.position,
            to: [0, 0, 0],
            fromKey: pulse.fromKey,
            toKey: 'core',
            color: '#00e5ff',
          });
        }
      }
    }
    return resolved;
  }, [activePulses, edges, positioned]);

  const tourRepo =
    idleTourHighlightIndex != null && idleTourHighlightIndex >= 0
      ? repos[idleTourHighlightIndex]?.fullName ?? null
      : null;

  return (
    <>
      <color attach="background" args={['#02070f']} />
      <fog attach="fog" args={['#02070f', 16, 44]} />

      <ambientLight intensity={0.45} color="#7dd3fc" />
      <pointLight position={[0, 6, 4]} intensity={2.2} color="#00e5ff" />
      <pointLight position={[-8, -3, -6]} intensity={1.1} color="#0ea5e9" />

      <AmbientParticles reducedMotion={reducedMotion} />
      <HolographicGrid />
      <TabletRxCore reducedMotion={reducedMotion} />
      <CrewRing missions={missions ?? []} reducedMotion={reducedMotion} onSelectBot={onSelectBot} />

      {edges.map((edge) => {
        const highlight =
          !focusMode ||
          !connectedRepoKeys ||
          connectedRepoKeys.has(edge.fromKey) ||
          connectedRepoKeys.has(edge.toKey);
        return (
          <Line
            key={edge.key}
            points={[edge.from, edge.to]}
            color={edge.color}
            lineWidth={0.8}
            transparent
            opacity={highlight ? 0.42 : 0.08}
          />
        );
      })}

      {pulseEdges.map((edge) => (
        <EdgePulse key={`pulse-${edge.key}-${edge.fromKey}`} edge={edge} speed={0.35} color="#00e5ff" />
      ))}

      {infraNodes.map((node) => {
        const visible =
          !focusMode ||
          !connectedRepoKeys ||
          connectedRepoKeys.has(node.key) ||
          node.key.includes('vercel');
        return <InfraNode3D key={node.key} node={node} dimmed={focusMode ? !visible : false} />;
      })}

      {positioned.map((item) => {
        const selected = item.repo.fullName === selectedFullName;
        const dimmed =
          Boolean(focusMode && connectedRepoKeys && !selected && !connectedRepoKeys.has(item.nodeKey));
        const tourHighlight = tourRepo === item.repo.fullName;
        return (
          <RepoNode3D
            key={item.repo.id}
            item={item}
            selected={selected}
            dimmed={dimmed}
            tourHighlight={tourHighlight}
            onSelect={onSelectRepo}
            reducedMotion={reducedMotion}
          />
        );
      })}

      <CameraRig
        targetPosition={selectedPosition}
        focusTrigger={focusTrigger}
        resetTrigger={resetTrigger}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
      />

      <PostProcessingBoundary>
        <EffectComposer multisampling={0}>
          <Bloom luminanceThreshold={0.55} mipmapBlur intensity={0.62} radius={0.55} />
        </EffectComposer>
      </PostProcessingBoundary>
    </>
  );
}

export function ProjectMap3DScene(props: ProjectMap3DSceneProps) {
  const [dpr, setDpr] = useState(1);
  const [frameloop, setFrameloop] = useState<'always' | 'never'>('always');

  useEffect(() => {
    const updateDpr = () => setDpr(Math.min(window.devicePixelRatio || 1, 1.5));
    updateDpr();
    window.addEventListener('resize', updateDpr);
    return () => window.removeEventListener('resize', updateDpr);
  }, []);

  useEffect(() => {
    function onVis() {
      setFrameloop(document.hidden ? 'never' : 'always');
    }
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <Canvas
      dpr={dpr}
      frameloop={frameloop}
      camera={{ position: [0, 4.6, 12.2], fov: 46, near: 0.1, far: 120 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      className="h-full w-full"
    >
      <SceneInner {...props} />
    </Canvas>
  );
}