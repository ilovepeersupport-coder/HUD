'use client';

import dynamic from 'next/dynamic';
import { Box, Maximize2 } from 'lucide-react';
import type { RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';

const ProjectMap3DScene = dynamic(
  () => import('./ProjectMap3DScene').then((mod) => mod.ProjectMap3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center font-hud-mono text-[9px] tracking-[0.16em] text-cyan-500/70 uppercase">
        Calibrating…
      </div>
    ),
  },
);

interface MiniMapPanelProps {
  repos: RepoSummary[];
  selectedRepo: RepoSummary | null;
  details: RepoDetailsApiResponse | null;
  missions: JarvisCommandRecord[];
  reducedMotion: boolean;
  onSelectRepo: (repo: RepoSummary) => void;
  onExpand: () => void;
}

/**
 * Dense dashboard tile: live constellation without heavy overlays.
 */
export function MiniMapPanel({
  repos,
  selectedRepo,
  details: _details,
  missions,
  reducedMotion,
  onSelectRepo,
  onExpand,
}: MiniMapPanelProps) {
  void _details;
  return (
    <section className="hud-panel hud-corners flex min-h-0 flex-col overflow-hidden rounded-sm">
      <div className="flex shrink-0 items-center justify-between border-b border-cyan-500/20 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <Box className="h-3.5 w-3.5 text-cyan-400" />
          <h3 className="font-hud-display text-[10px] font-semibold tracking-[0.16em] text-cyan-100 uppercase">
            Constellation
          </h3>
          <span className="font-hud-mono text-[9px] tabular-nums text-cyan-500/80">
            {repos.length}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00e5ff]" />
        </div>
        <button
          type="button"
          onClick={onExpand}
          className="flex cursor-pointer items-center gap-1 rounded-sm border border-cyan-500/30 px-1.5 py-0.5 font-hud-mono text-[9px] tracking-wider text-cyan-300 uppercase hover:border-cyan-300 hover:text-cyan-100"
          aria-label="Expand 3D map"
        >
          <Maximize2 className="h-3 w-3" />
          Expand
        </button>
      </div>
      <div className="relative min-h-0 flex-1 bg-[#02070f]">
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
    </section>
  );
}
