'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Info, X } from 'lucide-react';
import { useJarvisCommands } from '@/hooks/useJarvisCommands';
import { useLayoutPrefs } from '@/hooks/useLayoutPrefs';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { speakJarvis } from '@/hooks/useSpeechRecognition';
import { formatSyncClock } from '@/lib/format';
import type { PanelId, ZoneConfig } from '@/lib/hud/layout';
import {
  getTimeOfDayGreeting,
  type HudViewMode,
  type LocalJarvisActionType,
} from '@/lib/jarvis/local-commands';
import { playSfx } from '@/lib/sfx';
import type {
  RateLimitInfo,
  RepoDetailsApiResponse,
  ReposApiResponse,
  RepoSummary,
} from '@/lib/github/types';
import type { JarvisCommandRecord } from '@/lib/jarvis/types';
import type { DeploymentsOverviewResponse } from '@/lib/deployments/types';
import { AlertsSystem } from './AlertsSystem';
import { BootSequence } from './BootSequence';
import { BriefingCard } from './BriefingCard';
import { BotsPanel } from './BotsPanel';
import { CommandPalette } from './CommandPalette';
import { DeploymentsPanel, type DeployHealthSummary } from './DeploymentsPanel';
import { HistoryCharts } from './HistoryCharts';
import { JarvisCommandBar } from './JarvisCommandBar';
import { useKioskMode } from './KioskMode';
import { MissionsPanel } from './MissionsPanel';
import { ProjectMap3D } from './ProjectMap3D';
import { RepoInsightsPanel } from './RepoInsightsPanel';
import { RepoInspector } from './RepoInspector';
import { RepoListSidebar } from './RepoListSidebar';
import { ShortcutsHelp } from './ShortcutsHelp';
import { FullCommandWall } from './FullCommandWall';
import { SettingsPanel } from './SettingsPanel';
import { StatusHero } from './StatusHero';
import { TimelineView } from './TimelineView';
import { TopHeader } from './TopHeader';
import { LayoutPresetBar, ZoneRack } from './ZoneRack';

const AUTO_REFRESH_SECONDS = 60;
const BOOT_SESSION_KEY = 'hud_boot_seen_v1';
const GREETING_SESSION_KEY = 'hud_greeting_spoken_v1';

interface HudShellProps {
  operatorName: string;
  operatorUsername: string;
  initialReposData: ReposApiResponse | null;
  initialError: string | null;
}

export function HudShell({
  operatorName,
  operatorUsername,
  initialReposData,
  initialError,
}: HudShellProps) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();

  const [showBoot, setShowBoot] = useState(true);
  const [viewMode, setViewMode] = useState<HudViewMode>('dashboard');
  const [muted, setMuted] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [kioskActive, setKioskActive] = useState(false);
  const [largeType, setLargeType] = useState(false);
  const [focusBotName, setFocusBotName] = useState<string | null>(null);
  const prevViewRef = useRef<HudViewMode>('dashboard');

  const [repos, setRepos] = useState<RepoSummary[]>(initialReposData?.repos ?? []);
  const [authMode, setAuthMode] = useState<'authenticated' | 'public_fallback'>(
    initialReposData?.mode ?? 'public_fallback',
  );
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(
    initialReposData?.rateLimit ?? null,
  );
  const [syncedAt, setSyncedAt] = useState<string | null>(initialReposData?.syncedAt ?? null);
  const [warnings, setWarnings] = useState<string[]>(initialReposData?.warnings ?? []);
  const [dismissedWarnings, setDismissedWarnings] = useState(false);

  const [globalError, setGlobalError] = useState<string | null>(initialError);
  const [loadingRepos, setLoadingRepos] = useState(!initialReposData && !initialError);
  const [syncing, setSyncing] = useState(false);
  const [secondsToNextSync, setSecondsToNextSync] = useState(AUTO_REFRESH_SECONDS);

  const [selectedRepo, setSelectedRepo] = useState<RepoSummary | null>(
    initialReposData?.repos[0] ?? null,
  );
  const [detailsByFullName, setDetailsByFullName] = useState<Record<string, RepoDetailsApiResponse>>(
    {},
  );
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [deployRefreshKey, setDeployRefreshKey] = useState(0);
  const [deployForceRefresh, setDeployForceRefresh] = useState(false);
  const [deployHealth, setDeployHealth] = useState<DeployHealthSummary>({
    vercel: 'unconfigured',
    cloudflare: 'unconfigured',
    uptime: 'unknown',
  });

  const selectedFullNameRef = useRef<string | null>(selectedRepo?.fullName ?? null);
  selectedFullNameRef.current = selectedRepo?.fullName ?? null;

  const {
    commands: jarvisCommands,
    missions: jarvisMissions,
    storageMode: jarvisStorageMode,
    webhookConfigured: jarvisWebhookConfigured,
    refresh: refreshJarvisCommands,
    upsertCommand: upsertJarvisCommand,
  } = useJarvisCommands({
    muted,
    kioskActive,
  });

  const layout = useLayoutPrefs();

  const kiosk = useKioskMode({
    active: kioskActive,
    onActiveChange: setKioskActive,
    viewMode,
    onChangeView: setViewMode,
    largeType,
    onLargeTypeChange: setLargeType,
  });

  useEffect(() => {
    try {
      if (sessionStorage.getItem(BOOT_SESSION_KEY) === '1') {
        setShowBoot(false);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleCompleteBoot = useCallback(() => {
    setShowBoot(false);
    try {
      sessionStorage.setItem(BOOT_SESSION_KEY, '1');
      if (sessionStorage.getItem(GREETING_SESSION_KEY) !== '1') {
        sessionStorage.setItem(GREETING_SESSION_KEY, '1');
        speakJarvis(getTimeOfDayGreeting(operatorName.split(' ')[0] || 'Jeffrey'), muted);
      }
    } catch {
      speakJarvis(getTimeOfDayGreeting(operatorName.split(' ')[0] || 'Jeffrey'), muted);
    }
  }, [muted, operatorName]);

  /** Shared refresh key for deployments + alerts; force only on manual sync. */
  const bumpDeployments = useCallback((force = false) => {
    setDeployForceRefresh(force);
    setDeployRefreshKey((key) => key + 1);
  }, []);

  const fetchRepoDetails = useCallback(
    async (owner: string, repoName: string, force = false) => {
      const fullName = `${owner}/${repoName}`;
      setLoadingDetails(true);
      setDetailsError(null);

      try {
        const res = await fetch(
          `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}${force ? '?force=1' : ''}`,
          { cache: 'no-store' },
        );
        if (res.status === 401) {
          router.replace('/login');
          return;
        }
        const payload = (await res.json()) as RepoDetailsApiResponse & {
          error?: string;
          isRateLimited?: boolean;
          rateLimit?: RateLimitInfo;
        };

        if (!res.ok) {
          if (payload.rateLimit) setRateLimit(payload.rateLimit);
          setDetailsError(
            payload.isRateLimited
              ? `GitHub API rate limit exceeded. Quota resets at ${formatSyncClock(payload.rateLimit?.resetAt)}.`
              : payload.error || `Failed to load ${fullName} (HTTP ${res.status}).`,
          );
          return;
        }

        setDetailsByFullName((prev) => ({ ...prev, [fullName]: payload }));
        setRateLimit(payload.rateLimit);
        setSyncedAt(payload.syncedAt);
        setRepos((prev) =>
          prev.map((item) => (item.fullName === fullName ? payload.repo : item)),
        );
      } catch {
        setDetailsError(`Network error while loading ${fullName}.`);
      } finally {
        setLoadingDetails(false);
      }
    },
    [router],
  );

  const fetchRepos = useCallback(
    async (force = false) => {
      setSyncing(true);
      setGlobalError(null);

      try {
        const res = await fetch(`/api/github/repos${force ? '?force=1' : ''}`, {
          cache: 'no-store',
        });
        if (res.status === 401) {
          router.replace('/login');
          return;
        }

        const payload = (await res.json()) as ReposApiResponse & {
          error?: string;
          isRateLimited?: boolean;
          rateLimit?: RateLimitInfo;
        };

        if (!res.ok) {
          if (payload.rateLimit) setRateLimit(payload.rateLimit);
          setGlobalError(
            payload.isRateLimited
              ? `GitHub API rate limit reached (${payload.rateLimit?.remaining ?? 0}/${payload.rateLimit?.limit ?? 60}). Resets at ${formatSyncClock(payload.rateLimit?.resetAt)}.`
              : payload.error || `Unable to fetch repositories (HTTP ${res.status}).`,
          );
          return;
        }

        setRepos(payload.repos);
        setAuthMode(payload.mode);
        setRateLimit(payload.rateLimit);
        setSyncedAt(payload.syncedAt);
        setWarnings(payload.warnings);

        const currentSelected = selectedFullNameRef.current;
        const matched = payload.repos.find((r) => r.fullName === currentSelected);
        const nextSelected = matched ?? payload.repos[0] ?? null;
        setSelectedRepo(nextSelected);

        if (nextSelected && force) {
          void fetchRepoDetails(nextSelected.owner, nextSelected.name, true);
        }
      } catch {
        setGlobalError('Telemetry uplink interrupted — unable to reach server API.');
      } finally {
        setLoadingRepos(false);
        setSyncing(false);
        setSecondsToNextSync(AUTO_REFRESH_SECONDS);
        bumpDeployments(force);
      }
    },
    [bumpDeployments, fetchRepoDetails, router],
  );

  useEffect(() => {
    if (!initialReposData && !initialError) {
      void fetchRepos(false);
    } else {
      bumpDeployments(false);
    }
  }, [initialReposData, initialError, fetchRepos, bumpDeployments]);

  useEffect(() => {
    if (!selectedRepo) return;
    if (!detailsByFullName[selectedRepo.fullName]) {
      void fetchRepoDetails(selectedRepo.owner, selectedRepo.name, false);
    }
  }, [selectedRepo, detailsByFullName, fetchRepoDetails]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsToNextSync((prev) => {
        if (prev <= 1) {
          void fetchRepos(false);
          if (selectedFullNameRef.current) {
            const [owner, name] = selectedFullNameRef.current.split('/');
            if (owner && name) void fetchRepoDetails(owner, name, false);
          }
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fetchRepos, fetchRepoDetails]);

  // Keep StatusHero healthy even when Ops zone is collapsed
  useEffect(() => {
    let cancelled = false;
    async function loadHealth() {
      try {
        const res = await fetch(
          `/api/deployments/overview${deployForceRefresh ? '?force=1' : ''}`,
          { cache: 'no-store' },
        );
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as DeploymentsOverviewResponse;
        if (cancelled) return;
        setDeployHealth({
          vercel: payload.vercel?.health ?? 'unconfigured',
          cloudflare: payload.cloudflare?.health ?? 'unconfigured',
          uptime: payload.uptime?.health ?? 'unknown',
        });
      } catch {
        // keep last
      }
    }
    void loadHealth();
    return () => {
      cancelled = true;
    };
  }, [deployRefreshKey, deployForceRefresh]);

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  const openRepo = useCallback((repo: RepoSummary) => {
    setSelectedRepo(repo);
    setViewMode('dashboard');
  }, []);

  const openRepoGithub = useCallback((repo: RepoSummary) => {
    window.open(repo.htmlUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const runIntent = useCallback(
    (type: LocalJarvisActionType) => {
      switch (type) {
        case 'show_dashboard':
          setViewMode('dashboard');
          break;
        case 'show_map3d':
          setViewMode('map3d');
          break;
        case 'show_deployments':
          setViewMode('deployments');
          break;
        case 'show_timeline':
          setViewMode('timeline');
          break;
        case 'show_alerts':
          setAlertsOpen(true);
          setViewMode('alerts');
          break;
        case 'brief_me':
          setBriefingOpen(true);
          break;
        case 'kiosk_mode':
          setKioskActive((v) => !v);
          break;
        case 'sync':
          void fetchRepos(true);
          break;
        case 'lock':
          void handleLogout();
          break;
        case 'mute':
          setMuted(true);
          break;
        case 'unmute':
          setMuted(false);
          break;
        case 'help':
          setHelpOpen(true);
          break;
        case 'command_palette':
          setPaletteOpen(true);
          break;
        default:
          break;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- logout is stable enough
    [fetchRepos],
  );

  const sendBotMessage = useCallback(async (targetBot: string, message: string) => {
    const res = await fetch('/api/jarvis/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        command: `${targetBot}: ${message}`,
        source: 'text',
        targetBot,
        botMessage: message,
      }),
    });
    if (res.ok) {
      const payload = (await res.json()) as { command?: JarvisCommandRecord };
      if (payload.command) {
        upsertJarvisCommand(payload.command);
      }
      speakJarvis(`Sent to ${targetBot}.`, muted);
    }
  }, [muted, upsertJarvisCommand]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }

      if (typing || showBoot) return;

      if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (event.key === 'Escape') {
        setPaletteOpen(false);
        setHelpOpen(false);
        setBriefingOpen(false);
        if (kioskActive) setKioskActive(false);
        return;
      }
      if (event.key === '1') setViewMode('dashboard');
      else if (event.key === '2') setViewMode('map3d');
      else if (event.key === '3') setViewMode('deployments');
      else if (event.key === '4') setViewMode('timeline');
      else if (event.key === '5') {
        setAlertsOpen(true);
        setViewMode('alerts');
      } else if (event.key.toLowerCase() === 'r') {
        void fetchRepos(true);
      } else if (event.key.toLowerCase() === 'b') {
        setShowBoot(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fetchRepos, kioskActive, showBoot]);

  // When viewMode is alerts, keep drawer open
  useEffect(() => {
    if (viewMode === 'alerts') setAlertsOpen(true);
  }, [viewMode]);

  useEffect(() => {
    if (prevViewRef.current !== viewMode) {
      playSfx('open');
      prevViewRef.current = viewMode;
    }
  }, [viewMode]);

  const overlayPrevRef = useRef({ paletteOpen: false, helpOpen: false, briefingOpen: false, alertsOpen: false });
  useEffect(() => {
    const prev = overlayPrevRef.current;
    if (paletteOpen && !prev.paletteOpen) playSfx('open');
    if (!paletteOpen && prev.paletteOpen) playSfx('close');
    if (helpOpen && !prev.helpOpen) playSfx('open');
    if (!helpOpen && prev.helpOpen) playSfx('close');
    if (briefingOpen && !prev.briefingOpen) playSfx('open');
    if (!briefingOpen && prev.briefingOpen) playSfx('close');
    if (alertsOpen && !prev.alertsOpen) playSfx('open');
    if (!alertsOpen && prev.alertsOpen) playSfx('close');
    overlayPrevRef.current = { paletteOpen, helpOpen, briefingOpen, alertsOpen };
  }, [alertsOpen, briefingOpen, helpOpen, paletteOpen]);

  const activeDetails = selectedRepo ? detailsByFullName[selectedRepo.fullName] ?? null : null;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden hud-grid-bg">
      {showBoot && (
        <BootSequence onComplete={handleCompleteBoot} reducedMotion={reducedMotion} />
      )}

      <TopHeader
        viewMode={viewMode === 'alerts' ? 'dashboard' : viewMode}
        onChangeView={setViewMode}
        operatorName={operatorName}
        operatorUsername={operatorUsername}
        authMode={authMode}
        rateLimit={rateLimit}
        syncedAt={syncedAt}
        syncing={syncing}
        secondsToNextSync={secondsToNextSync}
        deployHealth={deployHealth}
        storageMode={jarvisStorageMode}
        alertCount={alertCount}
        onOpenAlerts={() => {
          setAlertsOpen(true);
          setViewMode('alerts');
        }}
        onManualSync={() => void fetchRepos(true)}
        onReplayBoot={() => setShowBoot(true)}
        onLogout={() => void handleLogout()}
        onOpenSettings={() => setSettingsOpen(true)}
        kioskActive={kioskActive}
      />

      <AlertsSystem
        muted={muted}
        refreshKey={deployRefreshKey}
        forceRefresh={deployForceRefresh}
        open={alertsOpen}
        onOpenChange={(open) => {
          setAlertsOpen(open);
          if (!open && viewMode === 'alerts') setViewMode('dashboard');
        }}
        onActiveCountChange={setAlertCount}
      />

      {(globalError || (!dismissedWarnings && warnings.length > 0)) && (
        <div className="z-10 shrink-0 px-3 pt-2.5">
          {globalError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-sm border border-red-500/45 bg-red-950/45 px-3.5 py-2 font-hud-mono text-xs text-red-100 shadow-[0_0_18px_rgba(239,68,68,0.18)]"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{globalError}</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchRepos(true)}
                className="shrink-0 cursor-pointer rounded-sm border border-red-400/50 bg-red-500/20 px-2.5 py-1 text-[10px] tracking-wider uppercase hover:bg-red-500/30"
              >
                Retry Uplink
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-sm border border-cyan-500/30 bg-cyan-950/35 px-3.5 py-1.5 font-hud-mono text-[11px] text-cyan-200/90">
              <div className="flex items-center gap-2 overflow-hidden">
                <Info className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span className="truncate">{warnings[0]}</span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedWarnings(true)}
                className="shrink-0 cursor-pointer text-cyan-400/80 hover:text-cyan-100"
                aria-label="Dismiss telemetry notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <main className="relative flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden p-2 md:gap-2 md:p-2.5">
        {(viewMode === 'dashboard' || viewMode === 'alerts') && (
          <div className="flex shrink-0 items-center gap-2">
            <div className="min-w-0 flex-1">
              <StatusHero
                deployHealth={deployHealth}
                alertCount={alertCount}
                storageMode={jarvisStorageMode}
                repos={repos}
                compact
                large={kioskActive && layout.tv}
                onOpenAlerts={() => {
                  setAlertsOpen(true);
                  setViewMode('alerts');
                }}
                onOpenDeployments={() => setViewMode('deployments')}
              />
            </div>
            <LayoutPresetBar preset={layout.prefs.preset} onChange={layout.setPreset} />
          </div>
        )}

        <div className="flex min-h-0 flex-1 gap-2 overflow-hidden">
          {viewMode !== 'map3d' && viewMode !== 'timeline' && viewMode !== 'dashboard' && viewMode !== 'alerts' && (
            <RepoListSidebar
              repos={repos}
              selectedFullName={selectedRepo?.fullName ?? null}
              onSelectRepo={(repo) => setSelectedRepo(repo)}
              loading={loadingRepos}
            />
          )}

          {viewMode === 'dashboard' || viewMode === 'alerts' ? (
            layout.prefs.preset === 'full' || layout.prefs.preset === 'tv' ? (
              <FullCommandWall
                repos={repos}
                selectedRepo={selectedRepo}
                activeDetails={activeDetails}
                loadingRepos={loadingRepos}
                loadingDetails={loadingDetails}
                detailsError={detailsError}
                jarvisMissions={jarvisMissions}
                jarvisCommands={jarvisCommands}
                deployRefreshKey={deployRefreshKey}
                deployForceRefresh={deployForceRefresh}
                reducedMotion={reducedMotion}
                focusBotName={focusBotName}
                tv={layout.tv}
                onSelectRepo={(repo) => setSelectedRepo(repo)}
                onFocusIn3D={() => setViewMode('map3d')}
                onOpen3DMap={() => setViewMode('map3d')}
                onHealthChange={setDeployHealth}
                onSendBot={sendBotMessage}
                onFocusBotConsumed={() => setFocusBotName(null)}
              />
            ) : (
            <ZoneRack
              zones={layout.prefs.zones}
              activeZone={layout.activeZone}
              onActiveZone={layout.setActiveZone}
              onToggleCollapse={layout.toggleCollapse}
              onTogglePin={layout.togglePin}
              onMoveZone={layout.moveZone}
              tv={layout.tv}
            >
              {(zone: ZoneConfig) => {
                const show = (id: PanelId) =>
                  zone.panels.includes(id) && !layout.prefs.hiddenPanels.includes(id);
                return (
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12 lg:gap-2">
                    {zone.id === 'code' && (
                      <>
                        {show('repos') && (
                          <div className="min-h-0 lg:col-span-3">
                            <RepoListSidebar
                              repos={repos}
                              selectedFullName={selectedRepo?.fullName ?? null}
                              onSelectRepo={(repo) => setSelectedRepo(repo)}
                              loading={loadingRepos}
                            />
                          </div>
                        )}
                        {show('inspector') && (
                          <div className="min-h-0 min-w-0 lg:col-span-6">
                            <RepoInspector
                              selectedRepo={selectedRepo}
                              details={activeDetails}
                              loading={loadingDetails}
                              error={detailsError}
                              onFocusIn3D={() => setViewMode('map3d')}
                            />
                          </div>
                        )}
                        {show('insights') && (
                          <div className="min-h-0 lg:col-span-3">
                            <RepoInsightsPanel repo={selectedRepo} />
                          </div>
                        )}
                      </>
                    )}
                    {zone.id === 'ops' && (
                      <>
                        {show('deployments') && (
                          <div className="min-h-0 min-w-0 lg:col-span-8">
                            <DeploymentsPanel
                              repos={repos}
                              onOpen3DMap={() => setViewMode('map3d')}
                              refreshKey={deployRefreshKey}
                              forceRefresh={deployForceRefresh}
                              onHealthChange={setDeployHealth}
                            />
                          </div>
                        )}
                        {show('history') && (
                          <div className="min-h-0 lg:col-span-4">
                            <HistoryCharts refreshKey={deployRefreshKey} />
                          </div>
                        )}
                      </>
                    )}
                    {zone.id === 'jarvis' && (
                      <>
                        {show('missions') && (
                          <div className="min-h-0 lg:col-span-3">
                            <MissionsPanel missions={jarvisMissions} />
                          </div>
                        )}
                        {show('bots') && (
                          <div className="min-h-0 lg:col-span-4">
                            <BotsPanel
                              missions={jarvisMissions}
                              commands={jarvisCommands}
                              onSend={sendBotMessage}
                              compact={!layout.tv}
                              focusBotName={focusBotName}
                              onFocusBotConsumed={() => setFocusBotName(null)}
                            />
                          </div>
                        )}
                        {show('timeline') && (
                          <div className="min-h-0 lg:col-span-5">
                            <TimelineView compact refreshKey={deployRefreshKey} />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              }}
            </ZoneRack>
            )
          ) : viewMode === 'deployments' ? (
            <>
              <DeploymentsPanel
                repos={repos}
                onOpen3DMap={() => setViewMode('map3d')}
                refreshKey={deployRefreshKey}
                forceRefresh={deployForceRefresh}
                onHealthChange={setDeployHealth}
              />
              <div className="flex w-[min(360px,38vw)] shrink-0 flex-col gap-3 overflow-hidden">
                <HistoryCharts refreshKey={deployRefreshKey} />
                <BotsPanel
                  missions={jarvisMissions}
                  commands={jarvisCommands}
                  onSend={sendBotMessage}
                  focusBotName={focusBotName}
                  onFocusBotConsumed={() => setFocusBotName(null)}
                />
              </div>
            </>
          ) : viewMode === 'timeline' ? (
            <TimelineView refreshKey={deployRefreshKey} />
          ) : (
            <ProjectMap3D
              repos={repos}
              selectedRepo={selectedRepo}
              details={activeDetails}
              onSelectRepo={(repo) => setSelectedRepo(repo)}
              onInspectRepo={() => setViewMode('dashboard')}
              reducedMotion={reducedMotion}
              missions={jarvisMissions}
              onSelectBot={(name) => {
                setViewMode('dashboard');
                layout.setActiveZone('jarvis');
                setFocusBotName(name);
              }}
              idleTour={kioskActive || layout.tv}
            />
          )}
        </div>
      </main>

      {kiosk.controls}

      <JarvisCommandBar
        repos={repos}
        muted={muted}
        onMutedChange={setMuted}
        commands={jarvisCommands}
        storageMode={jarvisStorageMode}
        webhookConfigured={jarvisWebhookConfigured}
        refreshCommands={refreshJarvisCommands}
        upsertCommand={upsertJarvisCommand}
        onChangeView={setViewMode}
        onSync={() => void fetchRepos(true)}
        onLock={() => void handleLogout()}
        onOpenRepo={openRepo}
        onOpenRepoGithub={openRepoGithub}
        onBrief={() => setBriefingOpen(true)}
        onToggleKiosk={() => setKioskActive((v) => !v)}
        onOpenAlerts={() => {
          setAlertsOpen(true);
          setViewMode('alerts');
        }}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <BriefingCard
        open={briefingOpen}
        onClose={() => setBriefingOpen(false)}
        muted={muted}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        repos={repos}
        onRunIntent={runIntent}
        onChangeView={setViewMode}
        onOpenRepo={openRepo}
        onSync={() => void fetchRepos(true)}
        onLock={() => void handleLogout()}
        onBrief={() => setBriefingOpen(true)}
        onToggleKiosk={() => setKioskActive((v) => !v)}
        onOpenAlerts={() => {
          setAlertsOpen(true);
          setViewMode('alerts');
        }}
        onOpenHelp={() => setHelpOpen(true)}
        onMessageBot={(botName) => {
          setPaletteOpen(false);
          setViewMode('dashboard');
          setFocusBotName(botName);
        }}
      />
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        muted={muted}
        onMutedChange={setMuted}
        kioskActive={kioskActive}
        onToggleKiosk={() => setKioskActive((v) => !v)}
        layoutPreset={layout.prefs.preset}
        onLayoutPreset={layout.setPreset}
      />
    </div>
  );
}
