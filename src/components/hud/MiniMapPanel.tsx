'use client';

import { useState } from 'react';
import { Box, Maximize2 } from 'lucide-react';
import type { RepoSummary } from '@/lib/github/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import { getCiMeta } from '@/lib/format';
import { ProjectMap3DScene } from './ProjectMap3D';

interface MiniMapPanelProps {
  repos: RepoSummary[];
  selectedRepo: RepoSummary | null;
  missions: JarvisCommandRecord[];
  reducedMotion: boolean;
  onSelectRepo: (repo: RepoSummary) => void;
  onExpand: () => void;
}

export function MiniMapPanel({
  repos,
  selectedRepo,
  missions,
  reducedMotion,
  onSelectRepo,
  onExpand,
}: MiniMapPanelProps) {
  const [preview3D, setPreview3D] = useState(false);
  // Keep nodes stationary when selecting one of the six visible repositories.
  const index = repos.findIndex((repo) => repo.id === selectedRepo?.id);
  const start = Math.max(0, Math.floor(index / 6) * 6);
  const nodes = repos.slice(start, start + 6);

  return (
    <section className="hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm">
      <div className="flex shrink-0 items-center justify-between border-b border-cyan-500/20 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Box className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold uppercase">Constellation</h3>
          <span className="font-hud-mono hidden text-[10px] text-slate-400 sm:inline">
            {!preview3D && repos.length > nodes.length && `${start + 1}–${start + nodes.length} / `}
            {repos.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPreview3D(!preview3D)}
          aria-pressed={preview3D}
          className="font-hud-mono ml-auto cursor-pointer rounded-sm border border-cyan-500/25 px-2 py-1 text-[10px] text-cyan-300 hover:text-white aria-pressed:bg-cyan-500/20"
        >
          3D preview
        </button>
        <button
          type="button"
          onClick={onExpand}
          aria-label="Expand 3D map"
          title="Expand 3D map"
          className="ml-2 cursor-pointer p-1 text-cyan-300 hover:text-white"
        >
          <Maximize2 size={15} />
        </button>
      </div>
      {preview3D ? (
        <div className="relative min-h-0 flex-1">
          <ProjectMap3DScene
            repos={repos}
            selectedFullName={selectedRepo?.fullName ?? null}
            onSelectRepo={onSelectRepo}
            focusTrigger={0}
            resetTrigger={0}
            autoRotate={!reducedMotion}
            reducedMotion={reducedMotion}
            focusMode={false}
            missions={missions}
            pulseQueue={[]}
            onPulseConsumed={() => undefined}
            idleTourHighlightIndex={-1}
          />
        </div>
      ) : (
        <OrbitNodes nodes={nodes} selectedRepo={selectedRepo} onSelectRepo={onSelectRepo} />
      )}
    </section>
  );
}

function OrbitNodes({
  nodes,
  selectedRepo,
  onSelectRepo,
}: Pick<MiniMapPanelProps, 'selectedRepo' | 'onSelectRepo'> & { nodes: RepoSummary[] }) {
  return (
    <div className="hud-orbits">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        fill="none"
      >
        {nodes.map((repo, i) => {
          const y = 17 + Math.floor(i / 2) * 33;
          return (
            <path
              key={repo.id}
              d={`M26 ${y} H32 L41 ${y * 0.5 + 25} H46`}
              transform={i % 2 ? 'translate(100 0) scale(-1 1)' : undefined}
              stroke={getCiMeta(repo.ciStatus).hex}
              opacity={repo.id === selectedRepo?.id ? 1 : 0.45}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {nodes.map((repo) => (
        <button
          type="button"
          key={repo.id}
          onClick={() => onSelectRepo(repo)}
          aria-pressed={repo.id === selectedRepo?.id}
          title={`${repo.fullName} · ${repo.ciSummary}`}
          className="font-hud-mono"
        >
          <span className="truncate">{repo.name}</span>
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${getCiMeta(repo.ciStatus).dotClass}`}
          />
        </button>
      ))}
    </div>
  );
}
