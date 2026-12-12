import 'server-only';
import { getRepositoryDetails, GitHubApiError, isValidRepoSegment } from '@/lib/github/client';
import type { RepoInsightsResponse } from '@/lib/hud/types';

const GITHUB_API_BASE = 'https://api.github.com';

async function githubGet<T>(path: string): Promise<T> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'TabletRx-HUD/4.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${GITHUB_API_BASE}${path}`, { headers, cache: 'no-store' });
  if (!res.ok) {
    throw new GitHubApiError(`GitHub API HTTP ${res.status}`, res.status, {
      limit: null,
      remaining: null,
      resetAt: null,
    });
  }
  return (await res.json()) as T;
}

export async function getRepoInsights(owner: string, repo: string): Promise<RepoInsightsResponse> {
  if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
    throw new GitHubApiError('Invalid repository.', 400, {
      limit: null,
      remaining: null,
      resetAt: null,
    });
  }

  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repo);

  const [details, languages, stats, contributors] = await Promise.all([
    getRepositoryDetails(owner, repo, false),
    githubGet<Record<string, number>>(`/repos/${encodedOwner}/${encodedRepo}/languages`).catch(
      () => ({} as Record<string, number>),
    ),
    githubGet<Array<{ days: number[]; total: number; week: number }>>(
      `/repos/${encodedOwner}/${encodedRepo}/stats/commit_activity`,
    ).catch(() => [] as Array<{ days: number[]; total: number; week: number }>),
    githubGet<Array<{ login?: string; contributions?: number }>>(
      `/repos/${encodedOwner}/${encodedRepo}/contributors?per_page=10`,
    ).catch(() => [] as Array<{ login?: string; contributions?: number }>),
  ]);

  const totalBytes = Object.values(languages).reduce((sum, n) => sum + n, 0) || 1;
  const languageList = Object.entries(languages)
    .map(([name, bytes]) => ({
      name,
      bytes,
      percent: Math.round((bytes / totalBytes) * 1000) / 10,
    }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8);

  // Last 12 weeks of commit activity
  const weeks = (Array.isArray(stats) ? stats : []).slice(-12).map((week) => ({
    week: new Date(week.week * 1000).toISOString(),
    days: week.days ?? [0, 0, 0, 0, 0, 0, 0],
    total: week.total ?? 0,
  }));

  const now = Date.now();
  const ages = details.pulls.map((pr) => (now - Date.parse(pr.createdAt)) / (1000 * 60 * 60));
  const avgPrAgeHours =
    ages.length > 0 ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : null;
  const oldestPrAgeHours = ages.length > 0 ? Math.round(Math.max(...ages) * 10) / 10 : null;

  return {
    owner,
    repo,
    languages: languageList,
    heatmap: weeks,
    contributors: (contributors ?? [])
      .filter((c) => c.login)
      .slice(0, 8)
      .map((c) => ({
        login: c.login as string,
        contributions: c.contributions ?? 0,
      })),
    openPrCount: details.pulls.length,
    avgPrAgeHours,
    oldestPrAgeHours,
    syncedAt: new Date().toISOString(),
  };
}
