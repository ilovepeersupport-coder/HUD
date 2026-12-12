'use client';

import type { RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import { BotsPanel } from './BotsPanel';
import { DeploymentsPanel, type DeployHealthSummary } from './DeploymentsPanel';
import { HistoryCharts } from './HistoryCharts';
import { MiniMapPanel } from './MiniMapPanel';
import { MissionsPanel } from './MissionsPanel';
import { RepoInsightsPanel } from './RepoInsightsPanel';
import { RepoInspector } from './RepoInspector';
import { RepoListSidebar } from './RepoListSidebar';
import { TimelineView } from './TimelineView';

export interface FullCommandWallProps {
  repos: RepoSummary[];
  selectedRepo: RepoSummary | null;
  activeDetails: RepoDetailsApiResponse | null;
  loadingRepos: boolean;
  loadingDetails: boolean;
  detailsError: string | null;
  jarvisMissions: JarvisCommandRecord[];
  jarvisCommands: JarvisCommandRecord[];
  deployRefreshKey: number;
  deployForceRefresh: boolean;
  reducedMotion: boolean;
  focusBotName: string | null;
  tv?: boolean;
  onSelectRepo: (repo: RepoSummary) => void;
  onFocusIn3D: () => void;
  onOpen3DMap: () => void;
  onHealthChange: (health: DeployHealthSummary) => void;
  onSendBot: (bot: string, message: string) => Promise<void>;
  onFocusBotConsumed: () => void;
}

/**
 * Dense Stark-style command wall — every panel visible at once.
 * Designed to fill 1080p / 4K without tabbed zones.
 */
export function FullCommandWall({
  repos,
  selectedRepo,
  activeDetails,
  loadingRepos,
  loadingDetails,
  detailsError,
  jarvisMissions,
  jarvisCommands,
  deployRefreshKey,
  deployForceRefresh,
  reducedMotion,
  focusBotName,
  tv = false,
  onSelectRepo,
  onFocusIn3D,
  onOpen3DMap,
  onHealthChange,
  onSendBot,
  onFocusBotConsumed,
}: FullCommandWallProps) {
  return (
    <div
      className={`grid min-h-0 flex-1 gap-2 overflow-hidden ${
        tv
          ? 'grid-cols-1 xl:grid-cols-[220px_minmax(0,1.4fr)_300px_340px]'
          : 'grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1.35fr)_280px_300px] 2xl:grid-cols-[220px_minmax(0,1.4fr)_300px_320px]'
      }`}
    >
      {/* Col 1 — repos */}
      <div className="hidden min-h-0 md:flex md:flex-col">
        <RepoListSidebar
          repos={repos}
          selectedFullName={selectedRepo?.fullName ?? null}
          onSelectRepo={onSelectRepo}
          loading={loadingRepos}
        />
      </div>

      {/* Col 2 — inspector + mini constellation */}
      <div className="flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden">
        <div className="min-h-0 flex-[1.35]">
          <RepoInspector
            selectedRepo={selectedRepo}
            details={activeDetails}
            loading={loadingDetails}
            error={detailsError}
            onFocusIn3D={onFocusIn3D}
          />
        </div>
        <div className="hidden min-h-[160px] flex-[0.85] xl:block 2xl:min-h-[200px]">
          <MiniMapPanel
            repos={repos}
            selectedRepo={selectedRepo}
            details={activeDetails}
            missions={jarvisMissions}
            reducedMotion={reducedMotion}
            onSelectRepo={onSelectRepo}
            onExpand={onOpen3DMap}
          />
        </div>
      </div>

      {/* Col 3 — missions / bots / history */}
      <div className="hidden min-h-0 flex-col gap-2 overflow-hidden xl:flex">
        <div className="min-h-0 basis-[28%] shrink-0 grow-0">
          <MissionsPanel missions={jarvisMissions} />
        </div>
        <div className="min-h-0 flex-1">
          <BotsPanel
            missions={jarvisMissions}
            commands={jarvisCommands}
            onSend={onSendBot}
            compact={!tv}
            focusBotName={focusBotName}
            onFocusBotConsumed={onFocusBotConsumed}
          />
        </div>
        <div className="h-[112px] shrink-0 2xl:h-[128px]">
          <HistoryCharts refreshKey={deployRefreshKey} />
        </div>
      </div>

      {/* Col 4 — insights / deploys / timeline */}
      <div className="hidden min-h-0 flex-col gap-2 overflow-hidden xl:flex">
        <div className="min-h-0 basis-[30%] shrink-0 grow-0 overflow-hidden">
          <RepoInsightsPanel repo={selectedRepo} />
        </div>
        <div className="min-h-0 flex-[1.1] overflow-hidden">
          <DeploymentsPanel
            repos={repos}
            onOpen3DMap={onOpen3DMap}
            refreshKey={deployRefreshKey}
            forceRefresh={deployForceRefresh}
            onHealthChange={onHealthChange}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          <TimelineView compact refreshKey={deployRefreshKey} />
        </div>
      </div>
    </div>
  );
}
