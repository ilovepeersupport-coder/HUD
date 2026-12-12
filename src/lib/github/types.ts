export type CiState = 'success' | 'pending' | 'failure' | 'neutral';

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
}

export interface RepoSummary {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  defaultBranch: string;
  language: string | null;
  stargazersCount: number;
  forksCount: number;
  openIssuesCount: number;
  pushedAt: string | null;
  updatedAt: string | null;
  topics: string[];
  archived: boolean;
  ciStatus: CiState;
  ciSummary: string;
  ciTotalCount: number;
  activityScore: number;
}

export interface RepoTreeNode {
  path: string;
  name: string;
  type: 'blob' | 'tree';
  size?: number;
  sha: string;
}

export interface RepoCommit {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorLogin: string | null;
  date: string | null;
  htmlUrl: string;
}

export interface RepoLabel {
  name: string;
  color: string;
}

export interface RepoPullRequest {
  id: number;
  number: number;
  title: string;
  state: string;
  draft: boolean;
  authorLogin: string;
  createdAt: string;
  updatedAt: string;
  headRef: string;
  baseRef: string;
  htmlUrl: string;
  labels: RepoLabel[];
}

export interface RepoIssue {
  id: number;
  number: number;
  title: string;
  state: string;
  authorLogin: string;
  comments: number;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  labels: RepoLabel[];
}

export interface RepoCheckRun {
  id: string;
  name: string;
  status: string;
  conclusion: string | null;
  state: CiState;
  source: 'check-run' | 'commit-status';
  startedAt: string | null;
  completedAt: string | null;
  htmlUrl: string | null;
}

export interface RepoCiReport {
  state: CiState;
  summary: string;
  sha: string | null;
  checks: RepoCheckRun[];
}

export interface ReposApiResponse {
  repos: RepoSummary[];
  mode: 'authenticated' | 'public_fallback';
  username: string;
  rateLimit: RateLimitInfo;
  syncedAt: string;
  cached: boolean;
  warnings: string[];
}

export interface RepoDetailsApiResponse {
  repo: RepoSummary;
  tree: RepoTreeNode[];
  treeTruncated: boolean;
  commits: RepoCommit[];
  pulls: RepoPullRequest[];
  issues: RepoIssue[];
  ci: RepoCiReport;
  rateLimit: RateLimitInfo;
  syncedAt: string;
  cached: boolean;
  warnings: string[];
}

export interface RepoFileApiResponse {
  path: string;
  name: string;
  size: number;
  content: string | null;
  binary: boolean;
  truncated: boolean;
  htmlUrl: string | null;
}
