'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Box,
  CheckCircle2,
  CircleDot,
  Clock,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  GitPullRequest,
  Lock,
  Globe,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime, getCiMeta } from '@/lib/format';
import type { CiState, RepoDetailsApiResponse, RepoSummary } from '@/lib/github/types';
import { FileTreePanel } from './FileTreePanel';

interface RepoInspectorProps {
  selectedRepo: RepoSummary | null;
  details: RepoDetailsApiResponse | null;
  loading: boolean;
  error: string | null;
  onFocusIn3D: () => void;
}

type InspectorTab = 'commits' | 'pulls' | 'issues' | 'ci';

function CiStatusIcon({ state, className = 'h-4 w-4' }: { state: CiState; className?: string }) {
  if (state === 'success') return <CheckCircle2 className={`${className} text-emerald-400`} />;
  if (state === 'pending') return <Clock className={`${className} text-amber-400`} />;
  if (state === 'failure') return <XCircle className={`${className} text-red-400`} />;
  return <ShieldCheck className={`${className} text-cyan-400`} />;
}

export function RepoInspector({
  selectedRepo,
  details,
  loading,
  error,
  onFocusIn3D,
}: RepoInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('commits');

  const repo = details?.repo ?? selectedRepo;

  if (!repo) {
    return (
      <section className="hud-panel hud-corners flex h-full flex-1 flex-col items-center justify-center rounded-sm p-8 text-center">
        <p className="font-hud-display text-sm tracking-[0.2em] text-cyan-300 uppercase">
          SELECT A REPOSITORY NODE
        </p>
        <p className="font-hud-mono mt-2 max-w-md text-xs text-slate-400">
          Choose any repository from the fleet rail or click a holographic node in the 3D Project
          Map to inspect files, commits, open pull requests, issues, and CI check runs.
        </p>
      </section>
    );
  }

  const ciState = details?.ci.state ?? repo.ciStatus;
  const ciSummary = details?.ci.summary ?? repo.ciSummary;
  const ciMeta = getCiMeta(ciState);

  const commits = details?.commits ?? [];
  const pulls = details?.pulls ?? [];
  const issues = details?.issues ?? [];
  const checks = details?.ci.checks ?? [];

  return (
    <section className="hud-inspector hud-scroll flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto">
      {/* Selected Repo Command Header */}
      <div className="hud-panel hud-corners shrink-0 rounded-sm px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 basis-full">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ciMeta.dotClass}`} />
              <h2 className="truncate text-2xl font-semibold tracking-tight text-white" title={repo.fullName}>
                {repo.name}
              </h2>
              <span className="font-hud-mono inline-flex items-center gap-1 rounded-sm border border-cyan-500/30 bg-cyan-950/60 px-2 py-0.5 text-[10px] text-cyan-300">
                {repo.private ? <Lock className="h-3 w-3 text-amber-300" /> : <Globe className="h-3 w-3" />}
                {repo.private ? 'PRIVATE' : 'PUBLIC'}
              </span>
              <span className="font-hud-mono inline-flex items-center gap-1 rounded-sm border border-cyan-500/25 bg-[#020a15]/80 px-2 py-0.5 text-[10px] text-cyan-200">
                <GitBranch className="h-3 w-3 text-cyan-400" />
                {repo.defaultBranch}
              </span>
              {repo.language && (
                <span className="font-hud-mono rounded-sm border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-200">
                  {repo.language}
                </span>
              )}
            </div>

            <p className="mt-1 line-clamp-2 text-sm text-slate-400" title={repo.description ?? undefined}>
              {repo.description || repo.fullName}
            </p>
          </div>

          {/* Right action buttons + CI Banner */}
          <div className="flex w-full flex-wrap items-center gap-2">
            <div
              title={ciSummary}
              className={`font-hud-mono mr-auto flex min-w-0 items-center gap-2 rounded-sm border px-2 py-1.5 text-[11px] ${ciMeta.badgeClass}`}
            >
              <CiStatusIcon state={ciState} className="h-3.5 w-3.5" />
              <span className="font-semibold tracking-wider uppercase">{ciMeta.label}</span>
              <span className="hud-ci-detail truncate opacity-80">· {ciSummary}</span>
            </div>

            <button
              type="button"
              onClick={onFocusIn3D}
              className="font-hud-mono flex cursor-pointer items-center gap-1.5 rounded-sm border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-[11px] tracking-wider text-cyan-100 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/25 hover:shadow-[0_0_16px_rgba(0,229,255,0.28)]"
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D Focus</span>
            </button>

            <a
              href={repo.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="font-hud-mono flex items-center gap-1.5 rounded-sm border border-cyan-500/30 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] text-cyan-300 transition hover:border-cyan-400 hover:text-cyan-100"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Telemetry stat bar */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-cyan-500/15 pt-2 font-hud-mono text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 text-cyan-400" />
            <strong className="text-cyan-100">{repo.stargazersCount}</strong> stars
          </span>
          <span className="flex items-center gap-1.5">
            <GitFork className="h-3.5 w-3.5 text-cyan-400" />
            <strong className="text-cyan-100">{repo.forksCount}</strong> forks
          </span>
          <span className="flex items-center gap-1.5">
            <GitPullRequest className="h-3.5 w-3.5 text-cyan-400" />
            <strong className="text-cyan-100">{pulls.length}</strong> open PRs
          </span>
          <span className="flex items-center gap-1.5">
            <CircleDot className="h-3.5 w-3.5 text-cyan-400" />
            <strong className="text-cyan-100">{issues.length}</strong> open issues
          </span>
          <span className="ml-auto text-[10px] text-cyan-400/85">
            LAST PUSH: {formatRelativeTime(repo.pushedAt)} · ACTIVITY {Math.round(repo.activityScore * 100)}%
          </span>
        </div>

        {error && (
          <div className="mt-2.5 flex items-center gap-2 rounded-sm border border-red-500/40 bg-red-950/35 px-3 py-2 font-hud-mono text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Main Split Body: Browsable File Tree + Live Telemetry Tabs */}
      <div className="hud-inspector-body grid flex-1 gap-3">
        {/* Left: File Tree (5 cols) */}
        <div className="min-h-0 min-w-0">
          <FileTreePanel
            owner={repo.owner}
            repoName={repo.name}
            defaultBranch={repo.defaultBranch}
            tree={details?.tree ?? []}
            truncated={details?.treeTruncated ?? false}
            loading={loading}
          />
        </div>

        {/* Right: Commits / PRs / Issues / CI (7 cols) */}
        <div className="hud-panel hud-corners flex min-h-0 min-w-0 flex-col overflow-hidden rounded-sm">
          {/* Tab Strip */}
          <div className="hud-tabs hud-scroll flex shrink-0 items-center overflow-x-auto border-b border-cyan-500/20">
            {(
              [
                { id: 'commits', label: 'Commits', count: commits.length, icon: GitCommitHorizontal },
                { id: 'pulls', label: 'PRs', count: pulls.length, icon: GitPullRequest },
                { id: 'issues', label: 'Issues', count: issues.length, icon: CircleDot },
                { id: 'ci', label: 'CI', count: checks.length, icon: ShieldCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={active}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1 border-b-2 px-1.5 py-2.5 text-xs font-medium transition ${
                    active
                      ? 'border-cyan-300 bg-cyan-500/15 text-cyan-50'
                      : 'border-transparent text-slate-400 hover:bg-cyan-500/5 hover:text-cyan-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-sm px-1.5 py-0.5 text-[10px] ${
                      active
                        ? 'bg-cyan-400/25 text-cyan-100'
                        : 'bg-cyan-950/60 text-cyan-400/80'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tab Panel Body */}
          <div className="hud-scroll flex-1 overflow-y-auto p-3">
            {loading && !details ? (
              <div className="space-y-2.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 animate-pulse rounded-sm border border-cyan-500/15 bg-cyan-950/25"
                  />
                ))}
              </div>
            ) : activeTab === 'commits' ? (
              commits.length === 0 ? (
                <div className="p-6 text-center font-hud-mono text-xs text-slate-400">
                  No commits found on <span className="text-cyan-300">{repo.defaultBranch}</span>.
                </div>
              ) : (
                <div className="space-y-2">
                  {commits.map((commit) => (
                    <a
                      key={commit.sha}
                      href={commit.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hud-panel-interactive block rounded-sm border border-cyan-500/20 bg-[#030d1c]/75 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="line-clamp-2 text-xs font-medium text-cyan-50">
                          {commit.message}
                        </p>
                        <span className="font-hud-mono shrink-0 rounded-sm border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          {commit.shortSha}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between font-hud-mono text-[10px] text-slate-400">
                        <span>
                          {commit.authorName}
                          {commit.authorLogin ? ` (@${commit.authorLogin})` : ''}
                        </span>
                        <span>{formatRelativeTime(commit.date)}</span>
                      </div>
                    </a>
                  ))}
                </div>
              )
            ) : activeTab === 'pulls' ? (
              pulls.length === 0 ? (
                <div className="p-6 text-center font-hud-mono text-xs text-slate-400">
                  Zero open pull requests on <span className="text-cyan-300">{repo.name}</span>.
                </div>
              ) : (
                <div className="space-y-2">
                  {pulls.map((pr) => (
                    <a
                      key={pr.id}
                      href={pr.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hud-panel-interactive block rounded-sm border border-cyan-500/20 bg-[#030d1c]/75 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-hud-mono text-xs font-semibold text-cyan-400">
                              #{pr.number}
                            </span>
                            {pr.draft && (
                              <span className="font-hud-mono rounded-sm border border-slate-500/40 bg-slate-800/70 px-1.5 py-0.5 text-[9px] text-slate-300 uppercase">
                                DRAFT
                              </span>
                            )}
                            <span className="truncate text-xs font-medium text-cyan-50">
                              {pr.title}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-hud-mono text-[10px] text-slate-400">
                            <span>@{pr.authorLogin}</span>
                            <span className="text-cyan-500/60">·</span>
                            <span className="text-cyan-300/80">
                              {pr.headRef} → {pr.baseRef}
                            </span>
                          </div>
                        </div>
                        <span className="font-hud-mono shrink-0 text-[10px] text-slate-400">
                          {formatRelativeTime(pr.updatedAt)}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )
            ) : activeTab === 'issues' ? (
              issues.length === 0 ? (
                <div className="p-6 text-center font-hud-mono text-xs text-slate-400">
                  Zero open issues on <span className="text-cyan-300">{repo.name}</span>.
                </div>
              ) : (
                <div className="space-y-2">
                  {issues.map((issue) => (
                    <a
                      key={issue.id}
                      href={issue.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hud-panel-interactive block rounded-sm border border-cyan-500/20 bg-[#030d1c]/75 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-hud-mono text-xs font-semibold text-emerald-400">
                              #{issue.number}
                            </span>
                            <span className="truncate text-xs font-medium text-cyan-50">
                              {issue.title}
                            </span>
                          </div>
                          {issue.labels.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {issue.labels.map((label) => (
                                <span
                                  key={label.name}
                                  className="font-hud-mono rounded-sm border border-cyan-500/30 bg-cyan-950/60 px-1.5 py-0.5 text-[9px] text-cyan-200"
                                >
                                  {label.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="font-hud-mono shrink-0 text-[10px] text-slate-400">
                          {formatRelativeTime(issue.updatedAt)}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-3">
                <div
                  className={`flex items-center justify-between rounded-sm border p-3 font-hud-mono text-xs ${ciMeta.badgeClass}`}
                >
                  <div className="flex items-center gap-2.5">
                    <CiStatusIcon state={ciState} className="h-5 w-5" />
                    <div>
                      <p className="font-semibold tracking-wider uppercase">{ciMeta.label}</p>
                      <p className="text-[11px] opacity-85">
                        Branch {repo.defaultBranch} · {ciSummary}
                      </p>
                    </div>
                  </div>
                  {details?.ci.sha && (
                    <span className="rounded-sm border border-current/30 px-2 py-0.5 text-[10px]">
                      {details.ci.sha.slice(0, 7)}
                    </span>
                  )}
                </div>

                {checks.length === 0 ? (
                  <div className="rounded-sm border border-cyan-500/20 bg-[#030d1c]/70 p-5 text-center font-hud-mono text-xs text-slate-400">
                    No GitHub Actions check-runs or commit statuses have been reported on{' '}
                    <span className="text-cyan-300">{repo.defaultBranch}</span>.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {checks.map((check) => {
                      const checkMeta = getCiMeta(check.state);
                      return (
                        <div
                          key={check.id}
                          className="flex items-center justify-between gap-3 rounded-sm border border-cyan-500/20 bg-[#030d1c]/75 p-3 font-hud-mono text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <CiStatusIcon state={check.state} className="h-4 w-4 shrink-0" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-cyan-50">{check.name}</p>
                              <p className="text-[10px] text-slate-400">
                                {check.source} · {check.status}
                                {check.conclusion ? ` (${check.conclusion})` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`rounded-sm border px-2 py-0.5 text-[10px] uppercase ${checkMeta.badgeClass}`}
                            >
                              {checkMeta.shortLabel}
                            </span>
                            {check.htmlUrl && (
                              <a
                                href={check.htmlUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-sm border border-cyan-500/30 p-1 text-cyan-300 hover:border-cyan-300"
                                title="Inspect check run"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
