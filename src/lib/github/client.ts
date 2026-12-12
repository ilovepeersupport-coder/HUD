import 'server-only';
import { ALLOWED_GITHUB_USERNAME } from '@/lib/auth/types';
import type {
  CiState,
  RateLimitInfo,
  RepoCheckRun,
  RepoCiReport,
  RepoCommit,
  RepoDetailsApiResponse,
  RepoFileApiResponse,
  RepoIssue,
  RepoPullRequest,
  ReposApiResponse,
  RepoSummary,
  RepoTreeNode,
} from './types';

const GITHUB_API_BASE = 'https://api.github.com';
const CACHE_TTL_MS = 45_000;
const SEGMENT_REGEX = /^[A-Za-z0-9._-]+$/;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
let latestRateLimit: RateLimitInfo = {
  limit: null,
  remaining: null,
  resetAt: null,
};

export class GitHubApiError extends Error {
  status: number;
  isRateLimited: boolean;
  rateLimit: RateLimitInfo;

  constructor(message: string, status: number, rateLimit: RateLimitInfo, isRateLimited = false) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.rateLimit = rateLimit;
    this.isRateLimited = isRateLimited;
  }
}

function getGitHubToken(): string | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  return token && token.length > 0 ? token : null;
}

function getFallbackUsername(): string {
  return process.env.HUD_GITHUB_USERNAME?.trim() || ALLOWED_GITHUB_USERNAME;
}

export function isValidRepoSegment(value: string): boolean {
  return Boolean(value && value.length <= 120 && SEGMENT_REGEX.test(value) && value !== '.' && value !== '..');
}

function parseRateLimitHeaders(headers: Headers): RateLimitInfo {
  const limitRaw = headers.get('x-ratelimit-limit');
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');

  const limit = limitRaw !== null ? Number.parseInt(limitRaw, 10) : null;
  const remaining = remainingRaw !== null ? Number.parseInt(remainingRaw, 10) : null;
  const resetSec = resetRaw !== null ? Number.parseInt(resetRaw, 10) : null;

  const info: RateLimitInfo = {
    limit: Number.isFinite(limit) ? limit : latestRateLimit.limit,
    remaining: Number.isFinite(remaining) ? remaining : latestRateLimit.remaining,
    resetAt: Number.isFinite(resetSec) && resetSec !== null
      ? new Date(resetSec * 1000).toISOString()
      : latestRateLimit.resetAt,
  };

  latestRateLimit = info;
  return info;
}

async function githubFetch<T>(path: string): Promise<{ data: T; rateLimit: RateLimitInfo }> {
  const token = getGitHubToken();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'TabletRx-HUD/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers,
    cache: 'no-store',
  });

  const rateLimit = parseRateLimitHeaders(response.headers);

  if (!response.ok) {
    let message = `GitHub API responded with HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload?.message) {
        message = payload.message;
      }
    } catch {
      // ignore non-JSON body
    }

    const isRateLimited =
      response.status === 429 ||
      (response.status === 403 &&
        (rateLimit.remaining === 0 || message.toLowerCase().includes('rate limit')));

    throw new GitHubApiError(message, response.status, rateLimit, isRateLimited);
  }

  const data = (await response.json()) as T;
  return { data, rateLimit };
}

function computeActivityScore(pushedAt: string | null, openIssuesCount: number, stars: number): number {
  let recency = 0.2;
  if (pushedAt) {
    const daysAgo = Math.max(0, (Date.now() - Date.parse(pushedAt)) / (1000 * 60 * 60 * 24));
    // Smooth exponential decay: pushed today = 1.0, 14d = ~0.78, 60d = ~0.48, 180d = ~0.24
    recency = 0.2 + 0.8 * Math.exp(-daysAgo / 75);
  }
  const activityBoost = Math.min(0.15, openIssuesCount * 0.015 + stars * 0.01);
  return Math.min(1, Math.max(0.18, Number((recency + activityBoost).toFixed(3))));
}

interface RawGitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  description: string | null;
  html_url: string;
  homepage: string | null;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  pushed_at: string | null;
  updated_at: string | null;
  topics?: string[];
  archived: boolean;
}

interface RawCheckRunsResponse {
  total_count: number;
  check_runs: Array<{
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    started_at: string | null;
    completed_at: string | null;
    html_url: string | null;
  }>;
}

interface RawCommitStatusResponse {
  state: string;
  sha: string;
  total_count: number;
  statuses: Array<{
    id: number;
    context: string;
    state: string;
    description: string | null;
    created_at: string;
    updated_at: string;
    target_url: string | null;
  }>;
}

function classifyCheckRun(status: string, conclusion: string | null): CiState {
  if (status !== 'completed') return 'pending';
  if (!conclusion) return 'neutral';
  if (conclusion === 'success') return 'success';
  if (conclusion === 'neutral' || conclusion === 'skipped') return 'neutral';
  return 'failure';
}

function classifyCommitStatus(state: string): CiState {
  if (state === 'success') return 'success';
  if (state === 'pending') return 'pending';
  if (state === 'failure' || state === 'error') return 'failure';
  return 'neutral';
}

function aggregateCiChecks(checks: RepoCheckRun[], sha: string | null): RepoCiReport {
  if (checks.length === 0) {
    return {
      state: 'neutral',
      summary: 'No CI checks reported',
      sha,
      checks: [],
    };
  }

  let failed = 0;
  let pending = 0;
  let passed = 0;

  for (const check of checks) {
    if (check.state === 'failure') failed += 1;
    else if (check.state === 'pending') pending += 1;
    else if (check.state === 'success') passed += 1;
  }

  if (failed > 0) {
    return {
      state: 'failure',
      summary: `${failed} failed · ${passed}/${checks.length} passing`,
      sha,
      checks,
    };
  }
  if (pending > 0) {
    return {
      state: 'pending',
      summary: `${pending} running · ${passed}/${checks.length} passing`,
      sha,
      checks,
    };
  }
  if (passed > 0) {
    return {
      state: 'success',
      summary: `${passed}/${checks.length} checks passing`,
      sha,
      checks,
    };
  }
  return {
    state: 'neutral',
    summary: `${checks.length} neutral/skipped`,
    sha,
    checks,
  };
}

async function fetchRepoCiStatus(
  owner: string,
  repo: string,
  ref: string,
  includeCommitStatus = true,
): Promise<RepoCiReport> {
  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repo);
  const encodedRef = encodeURIComponent(ref);

  const checks: RepoCheckRun[] = [];
  let sha: string | null = null;

  const [checkRunsResult, commitStatusResult] = await Promise.allSettled([
    githubFetch<RawCheckRunsResponse>(
      `/repos/${encodedOwner}/${encodedRepo}/commits/${encodedRef}/check-runs?per_page=30`,
    ),
    includeCommitStatus
      ? githubFetch<RawCommitStatusResponse>(
          `/repos/${encodedOwner}/${encodedRepo}/commits/${encodedRef}/status`,
        )
      : Promise.resolve(null),
  ]);

  if (checkRunsResult.status === 'fulfilled') {
    for (const run of checkRunsResult.value.data.check_runs ?? []) {
      checks.push({
        id: `cr-${run.id}`,
        name: run.name,
        status: run.status,
        conclusion: run.conclusion,
        state: classifyCheckRun(run.status, run.conclusion),
        source: 'check-run',
        startedAt: run.started_at,
        completedAt: run.completed_at,
        htmlUrl: run.html_url,
      });
    }
  }

  if (commitStatusResult.status === 'fulfilled' && commitStatusResult.value) {
    sha = commitStatusResult.value.data.sha ?? null;
    for (const st of commitStatusResult.value.data.statuses ?? []) {
      checks.push({
        id: `st-${st.id}`,
        name: st.context,
        status: st.state,
        conclusion: st.description,
        state: classifyCommitStatus(st.state),
        source: 'commit-status',
        startedAt: st.created_at,
        completedAt: st.updated_at,
        htmlUrl: st.target_url,
      });
    }
  }

  return aggregateCiChecks(checks, sha);
}

function mapRawRepo(raw: RawGitHubRepo, ci?: RepoCiReport): RepoSummary {
  return {
    id: raw.id,
    name: raw.name,
    fullName: raw.full_name,
    owner: raw.owner.login,
    private: raw.private,
    description: raw.description,
    htmlUrl: raw.html_url,
    homepage: raw.homepage,
    defaultBranch: raw.default_branch || 'main',
    language: raw.language,
    stargazersCount: raw.stargazers_count ?? 0,
    forksCount: raw.forks_count ?? 0,
    openIssuesCount: raw.open_issues_count ?? 0,
    pushedAt: raw.pushed_at,
    updatedAt: raw.updated_at,
    topics: Array.isArray(raw.topics) ? raw.topics : [],
    archived: Boolean(raw.archived),
    ciStatus: ci?.state ?? 'neutral',
    ciSummary: ci?.summary ?? 'No CI checks reported',
    ciTotalCount: ci?.checks.length ?? 0,
    activityScore: computeActivityScore(
      raw.pushed_at,
      raw.open_issues_count ?? 0,
      raw.stargazers_count ?? 0,
    ),
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await mapper(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function listRepositories(forceRefresh = false): Promise<ReposApiResponse> {
  const token = getGitHubToken();
  const mode: 'authenticated' | 'public_fallback' = token ? 'authenticated' : 'public_fallback';
  const username = getFallbackUsername();
  const cacheKey = `repos:${mode}:${username}`;

  const cached = memoryCache.get(cacheKey) as CacheEntry<ReposApiResponse> | undefined;
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, cached: true };
  }

  const warnings: string[] = [];
  if (mode === 'public_fallback') {
    warnings.push(
      `No GITHUB_TOKEN configured — displaying public repositories for @${username} (unauthenticated 60 req/hr limit).`,
    );
  }

  try {
    const endpoint = token
      ? '/user/repos?affiliation=owner,collaborator,organization_member&sort=pushed&direction=desc&per_page=100'
      : `/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&direction=desc&per_page=100`;

    const { data: rawRepos, rateLimit } = await githubFetch<RawGitHubRepo[]>(endpoint);

    // Conserve unauthenticated API quota: only probe CI on top repos when quota allows
    const maxCiProbes = token ? Math.min(rawRepos.length, 30) : Math.min(rawRepos.length, 8);
    const shouldProbeCi = rateLimit.remaining === null || rateLimit.remaining > 12;

    if (!shouldProbeCi) {
      warnings.push('GitHub API rate limit is low — deferred bulk CI checks to preserve quota.');
    }

    const reposToProbe = shouldProbeCi ? rawRepos.slice(0, maxCiProbes) : [];
    const ciMap = new Map<number, RepoCiReport>();

    if (reposToProbe.length > 0) {
      await mapWithConcurrency(reposToProbe, 4, async (raw) => {
        try {
          const ci = await fetchRepoCiStatus(
            raw.owner.login,
            raw.name,
            raw.default_branch || 'main',
            Boolean(token), // save 1 call per repo when unauthenticated
          );
          ciMap.set(raw.id, ci);
        } catch {
          // Non-fatal: empty repos or restricted checks fall back to neutral
        }
      });
    }

    const repos = rawRepos.map((raw) => mapRawRepo(raw, ciMap.get(raw.id)));

    const payload: ReposApiResponse = {
      repos,
      mode,
      username,
      rateLimit: latestRateLimit,
      syncedAt: new Date().toISOString(),
      cached: false,
      warnings,
    };

    memoryCache.set(cacheKey, {
      data: payload,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return payload;
  } catch (error) {
    if (error instanceof GitHubApiError && error.isRateLimited && cached) {
      return {
        ...cached.data,
        cached: true,
        rateLimit: error.rateLimit,
        warnings: [
          ...cached.data.warnings,
          'GitHub API rate limit reached — displaying last cached telemetry snapshot.',
        ],
      };
    }
    throw error;
  }
}

interface RawGitTreeResponse {
  sha: string;
  truncated: boolean;
  tree: Array<{
    path: string;
    type: 'blob' | 'tree' | 'commit';
    size?: number;
    sha: string;
  }>;
}

interface RawCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
}

interface RawPull {
  id: number;
  number: number;
  title: string;
  state: string;
  draft?: boolean;
  created_at: string;
  updated_at: string;
  html_url: string;
  user?: { login?: string } | null;
  head?: { ref?: string };
  base?: { ref?: string };
  labels?: Array<{ name?: string; color?: string }>;
}

interface RawIssue {
  id: number;
  number: number;
  title: string;
  state: string;
  comments: number;
  created_at: string;
  updated_at: string;
  html_url: string;
  pull_request?: unknown;
  user?: { login?: string } | null;
  labels?: Array<{ name?: string; color?: string }>;
}

export async function getRepositoryDetails(
  owner: string,
  repo: string,
  forceRefresh = false,
): Promise<RepoDetailsApiResponse> {
  if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
    throw new GitHubApiError('Invalid repository owner or name.', 400, latestRateLimit);
  }

  const token = getGitHubToken();
  const cacheKey = `repo-detail:${token ? 'auth' : 'pub'}:${owner}/${repo}`;
  const cached = memoryCache.get(cacheKey) as CacheEntry<RepoDetailsApiResponse> | undefined;

  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, cached: true };
  }

  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repo);
  const warnings: string[] = [];

  try {
    const { data: rawRepo } = await githubFetch<RawGitHubRepo>(
      `/repos/${encodedOwner}/${encodedRepo}`,
    );
    const branch = rawRepo.default_branch || 'main';
    const encodedBranch = encodeURIComponent(branch);

    const [treeRes, commitsRes, pullsRes, issuesRes, ciRes] = await Promise.allSettled([
      githubFetch<RawGitTreeResponse>(
        `/repos/${encodedOwner}/${encodedRepo}/git/trees/${encodedBranch}?recursive=1`,
      ),
      githubFetch<RawCommit[]>(
        `/repos/${encodedOwner}/${encodedRepo}/commits?sha=${encodedBranch}&per_page=15`,
      ),
      githubFetch<RawPull[]>(
        `/repos/${encodedOwner}/${encodedRepo}/pulls?state=open&sort=updated&direction=desc&per_page=20`,
      ),
      githubFetch<RawIssue[]>(
        `/repos/${encodedOwner}/${encodedRepo}/issues?state=open&sort=updated&direction=desc&per_page=30`,
      ),
      fetchRepoCiStatus(owner, repo, branch, true),
    ]);

    let tree: RepoTreeNode[] = [];
    let treeTruncated = false;
    if (treeRes.status === 'fulfilled') {
      treeTruncated = Boolean(treeRes.value.data.truncated);
      tree = (treeRes.value.data.tree ?? [])
        .filter((item): item is { path: string; type: 'blob' | 'tree'; size?: number; sha: string } =>
          item.type === 'blob' || item.type === 'tree',
        )
        .map((item) => ({
          path: item.path,
          name: item.path.split('/').pop() || item.path,
          type: item.type,
          size: item.size,
          sha: item.sha,
        }));
    } else {
      warnings.push('File tree unavailable (repository may be empty or branch uninitialized).');
    }

    let commits: RepoCommit[] = [];
    if (commitsRes.status === 'fulfilled') {
      commits = (commitsRes.value.data ?? []).map((item) => ({
        sha: item.sha,
        shortSha: item.sha.slice(0, 7),
        message: item.commit.message.split('\n')[0] || '(no commit message)',
        authorName: item.commit.author?.name || item.author?.login || 'Unknown',
        authorLogin: item.author?.login ?? null,
        date: item.commit.author?.date ?? null,
        htmlUrl: item.html_url,
      }));
    } else {
      warnings.push('Commit history could not be loaded.');
    }

    let pulls: RepoPullRequest[] = [];
    if (pullsRes.status === 'fulfilled') {
      pulls = (pullsRes.value.data ?? []).map((pr) => ({
        id: pr.id,
        number: pr.number,
        title: pr.title,
        state: pr.state,
        draft: Boolean(pr.draft),
        authorLogin: pr.user?.login || 'unknown',
        createdAt: pr.created_at,
        updatedAt: pr.updated_at,
        headRef: pr.head?.ref || '',
        baseRef: pr.base?.ref || branch,
        htmlUrl: pr.html_url,
        labels: (pr.labels ?? [])
          .filter((l): l is { name: string; color: string } => Boolean(l.name))
          .map((l) => ({ name: l.name, color: l.color || '38bdf8' })),
      }));
    } else {
      warnings.push('Open pull requests could not be loaded.');
    }

    let issues: RepoIssue[] = [];
    if (issuesRes.status === 'fulfilled') {
      issues = (issuesRes.value.data ?? [])
        .filter((item) => !item.pull_request)
        .map((issue) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          authorLogin: issue.user?.login || 'unknown',
          comments: issue.comments ?? 0,
          createdAt: issue.created_at,
          updatedAt: issue.updated_at,
          htmlUrl: issue.html_url,
          labels: (issue.labels ?? [])
            .filter((l): l is { name: string; color: string } => Boolean(l.name))
            .map((l) => ({ name: l.name, color: l.color || '38bdf8' })),
        }));
    } else {
      warnings.push('Open issues could not be loaded.');
    }

    const ci: RepoCiReport =
      ciRes.status === 'fulfilled'
        ? ciRes.value
        : { state: 'neutral', summary: 'CI status unavailable', sha: null, checks: [] };

    const payload: RepoDetailsApiResponse = {
      repo: mapRawRepo(rawRepo, ci),
      tree,
      treeTruncated,
      commits,
      pulls,
      issues,
      ci,
      rateLimit: latestRateLimit,
      syncedAt: new Date().toISOString(),
      cached: false,
      warnings,
    };

    memoryCache.set(cacheKey, {
      data: payload,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return payload;
  } catch (error) {
    if (error instanceof GitHubApiError && error.isRateLimited && cached) {
      return {
        ...cached.data,
        cached: true,
        rateLimit: error.rateLimit,
        warnings: [
          ...cached.data.warnings,
          'GitHub API rate limit reached — displaying last cached repository telemetry.',
        ],
      };
    }
    throw error;
  }
}

interface RawFileContent {
  name: string;
  path: string;
  size: number;
  type: string;
  encoding?: string;
  content?: string;
  html_url?: string | null;
}

const MAX_PREVIEW_BYTES = 180_000;

export async function getRepositoryFile(
  owner: string,
  repo: string,
  filePath: string,
  ref?: string,
): Promise<RepoFileApiResponse> {
  if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
    throw new GitHubApiError('Invalid repository owner or name.', 400, latestRateLimit);
  }

  const sanitizedPath = filePath.replace(/^\/+/, '');
  if (!sanitizedPath || sanitizedPath.includes('..')) {
    throw new GitHubApiError('Invalid file path.', 400, latestRateLimit);
  }

  const encodedSegments = sanitizedPath.split('/').map(encodeURIComponent).join('/');
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';

  const { data } = await githubFetch<RawFileContent>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedSegments}${query}`,
  );

  if (data.type !== 'file') {
    throw new GitHubApiError('Requested path is not a file.', 400, latestRateLimit);
  }

  if (data.size > MAX_PREVIEW_BYTES || !data.content) {
    return {
      path: data.path,
      name: data.name,
      size: data.size,
      content: null,
      binary: false,
      truncated: true,
      htmlUrl: data.html_url ?? null,
    };
  }

  const buffer = Buffer.from(data.content.replace(/\n/g, ''), 'base64');
  // Simple binary heuristic: null byte in first 4KB
  const sampleLength = Math.min(buffer.length, 4096);
  let binary = false;
  for (let i = 0; i < sampleLength; i += 1) {
    if (buffer[i] === 0) {
      binary = true;
      break;
    }
  }

  return {
    path: data.path,
    name: data.name,
    size: data.size,
    content: binary ? null : buffer.toString('utf8'),
    binary,
    truncated: false,
    htmlUrl: data.html_url ?? null,
  };
}
