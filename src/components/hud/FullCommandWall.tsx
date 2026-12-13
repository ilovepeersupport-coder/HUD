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
 * Grid rows/cols keep inspector and constellation from overlapping.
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
    <div className="hud-wall hud-scroll">
      <div className="hud-fleet">
        <RepoListSidebar
          repos={repos}
          selectedFullName={selectedRepo?.fullName ?? null}
          onSelectRepo={onSelectRepo}
          loading={loadingRepos}
        />
      </div>

      <div className="hud-core">
        <div className="min-h-0">
          <RepoInspector
            selectedRepo={selectedRepo}
            details={activeDetails}
            loading={loadingDetails}
            error={detailsError}
            onFocusIn3D={onFocusIn3D}
          />
        </div>
        <MiniMapPanel
          repos={repos}
          selectedRepo={selectedRepo}
          reducedMotion={reducedMotion}
          missions={jarvisMissions}
          onSelectRepo={onSelectRepo}
          onExpand={onOpen3DMap}
        />
      </div>

      <div className="hud-crew">
        <div className="min-h-0 overflow-hidden">
          <MissionsPanel missions={jarvisMissions} />
        </div>
        <div className="min-h-0 overflow-hidden">
          <BotsPanel
            missions={jarvisMissions}
            commands={jarvisCommands}
            onSend={onSendBot}
            compact={!tv}
            focusBotName={focusBotName}
            onFocusBotConsumed={onFocusBotConsumed}
          />
        </div>
        <div className="min-h-0 overflow-hidden">
          <HistoryCharts refreshKey={deployRefreshKey} />
        </div>
      </div>

      <div className="hud-ops">
        <div className="min-h-0 overflow-hidden">
          <RepoInsightsPanel repo={selectedRepo} />
        </div>
        <div className="min-h-0 overflow-hidden">
          <DeploymentsPanel
            repos={repos}
            onOpen3DMap={onOpen3DMap}
            refreshKey={deployRefreshKey}
            forceRefresh={deployForceRefresh}
            onHealthChange={onHealthChange}
            compact
          />
        </div>
        <div className="min-h-0 overflow-hidden">
          <TimelineView compact refreshKey={deployRefreshKey} />
        </div>
      </div>
    </div>
  );
}
