'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Info, X } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatSyncClock } from '@/lib/format';
import type {
  RateLimitInfo,
  RepoDetailsApiResponse,
  ReposApiResponse,
  RepoSummary,
} from '@/lib/github/types';
import { BootSequence } from './BootSequence';
import { DeploymentsPanel, type DeployHealthSummary } from './DeploymentsPanel';
import { JarvisCommandBar } from './JarvisCommandBar';
import { ProjectMap3D } from './ProjectMap3D';
import { RepoInspector } from './RepoInspector';
import { RepoListSidebar } from './RepoListSidebar';
import { TopHeader, type HudViewMode } from './TopHeader';

const AUTO_REFRESH_SECONDS = 60;
const BOOT_SESSION_KEY = 'hud_boot_seen_v1';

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

  // Show boot sequence on fresh browser session
  useEffect(() => {
    try {
      if (sessionStorage.getItem(BOOT_SESSION_KEY) === '1') {
        setShowBoot(false);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const handleCompleteBoot = useCallback(() => {
    setShowBoot(false);
    try {
      sessionStorage.setItem(BOOT_SESSION_KEY, '1');
    } catch {
      // ignore storage access issues
    }
  }, []);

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
        // Keep repo summary CI status synchronized with fresh details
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

  // Initial repos fetch if SSR didn't supply them
  useEffect(() => {
    if (!initialReposData && !initialError) {
      void fetchRepos(false);
    } else {
      // Kick off first deployments refresh even when GitHub SSR already succeeded
      bumpDeployments(false);
    }
  }, [initialReposData, initialError, fetchRepos, bumpDeployments]);

  // Load selected repo details whenever selection changes
  useEffect(() => {
    if (!selectedRepo) return;
    if (!detailsByFullName[selectedRepo.fullName]) {
      void fetchRepoDetails(selectedRepo.owner, selectedRepo.name, false);
    }
  }, [selectedRepo, detailsByFullName, fetchRepoDetails]);

  // Auto-refresh every 60 seconds with live countdown (GitHub + deployments + uptime)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsToNextSync((prev) => {
        if (prev <= 1) {
          void fetchRepos(false);
          if (selectedFullNameRef.current) {
            const [owner, name] = selectedFullNameRef.current.split('/');
            if (owner && name) {
              void fetchRepoDetails(owner, name, false);
            }
          }
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [fetchRepos, fetchRepoDetails]);

  // Global keyboard shortcuts for fast TV / keyboard navigation
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (showBoot) return;

      if (event.key === '1') {
        setViewMode('dashboard');
      } else if (event.key === '2') {
        setViewMode('map3d');
      } else if (event.key.toLowerCase() === 'r') {
        void fetchRepos(true);
      } else if (event.key.toLowerCase() === 'b') {
        setShowBoot(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fetchRepos, showBoot]);

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  const activeDetails = selectedRepo ? detailsByFullName[selectedRepo.fullName] ?? null : null;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden hud-grid-bg">
      {showBoot && (
        <BootSequence onComplete={handleCompleteBoot} reducedMotion={reducedMotion} />
      )}

      <TopHeader
        viewMode={viewMode}
        onChangeView={setViewMode}
        operatorName={operatorName}
        operatorUsername={operatorUsername}
        authMode={authMode}
        rateLimit={rateLimit}
        syncedAt={syncedAt}
        syncing={syncing}
        secondsToNextSync={secondsToNextSync}
        deployHealth={deployHealth}
        onManualSync={() => void fetchRepos(true)}
        onReplayBoot={() => setShowBoot(true)}
        onLogout={() => void handleLogout()}
      />

      {/* Rate-limit / Error / Public-Mode Status Strip */}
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

      {/* Main Command Workspace */}
      <main className="relative flex min-h-0 flex-1 gap-3 overflow-hidden p-3">
        <RepoListSidebar
          repos={repos}
          selectedFullName={selectedRepo?.fullName ?? null}
          onSelectRepo={(repo) => setSelectedRepo(repo)}
          loading={loadingRepos}
        />

        {viewMode === 'dashboard' ? (
          <>
            <RepoInspector
              selectedRepo={selectedRepo}
              details={activeDetails}
              loading={loadingDetails}
              error={detailsError}
              onFocusIn3D={() => setViewMode('map3d')}
            />
            <DeploymentsPanel
              repos={repos}
              onOpen3DMap={() => setViewMode('map3d')}
              refreshKey={deployRefreshKey}
              forceRefresh={deployForceRefresh}
              onHealthChange={setDeployHealth}
            />
          </>
        ) : (
          <ProjectMap3D
            repos={repos}
            selectedRepo={selectedRepo}
            details={activeDetails}
            onSelectRepo={(repo) => setSelectedRepo(repo)}
            onInspectRepo={() => setViewMode('dashboard')}
            reducedMotion={reducedMotion}
          />
        )}
      </main>

      {/* Bottom Persistent JARVIS Command Bar (Milestone 3) */}
      <JarvisCommandBar
        repos={repos}
        onChangeView={setViewMode}
        onSync={() => void fetchRepos(true)}
        onLock={() => void handleLogout()}
        onOpenRepo={(repo) => {
          setSelectedRepo(repo);
          setViewMode('dashboard');
        }}
      />
    </div>
  );
}
