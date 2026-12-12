import 'server-only';
import { getVercelStatus } from '@/lib/deployments/vercel';
import { getUptimeStatus } from '@/lib/deployments/uptime';
import { getRepositoryDetails, listRepositories } from '@/lib/github/client';
import { evaluateAlerts } from '@/lib/hud/alerts';
import { loadPersistedTimeline, persistTimelineEvents } from '@/lib/hud/history';
import type { TimelineItem, TimelineResponse } from '@/lib/hud/types';
import { listJarvisCommands } from '@/lib/jarvis/store';

export async function buildTimeline(): Promise<TimelineResponse> {
  const [reposData, vercel, uptime, alerts, commands, persisted] = await Promise.all([
    listRepositories(false).catch(() => null),
    getVercelStatus(false),
    getUptimeStatus(false),
    evaluateAlerts(false),
    listJarvisCommands(40),
    loadPersistedTimeline(200),
  ]);

  const repos = (reposData?.repos ?? []).slice(0, 6);
  const details = await Promise.all(
    repos.map((repo) => getRepositoryDetails(repo.owner, repo.name, false).catch(() => null)),
  );

  const items: TimelineItem[] = [];

  details.forEach((detail, idx) => {
    const repo = repos[idx];
    if (!detail || !repo) return;
    for (const commit of detail.commits.slice(0, 5)) {
      items.push({
        id: `commit:${commit.sha}`,
        type: 'commit',
        title: commit.message,
        detail: `${repo.name} · ${commit.authorName}`,
        at: commit.date ?? detail.syncedAt,
        href: commit.htmlUrl,
        tone: 'cyan',
        meta: commit.shortSha,
      });
    }
    for (const pr of detail.pulls.slice(0, 4)) {
      items.push({
        id: `pr:${repo.fullName}:${pr.number}`,
        type: 'pr',
        title: `PR #${pr.number}: ${pr.title}`,
        detail: `${repo.name} · @${pr.authorLogin}`,
        at: pr.updatedAt,
        href: pr.htmlUrl,
        tone: 'emerald',
        meta: pr.draft ? 'DRAFT' : 'OPEN',
      });
    }
    for (const issue of detail.issues.slice(0, 4)) {
      items.push({
        id: `issue:${repo.fullName}:${issue.number}`,
        type: 'issue',
        title: `Issue #${issue.number}: ${issue.title}`,
        detail: `${repo.name} · @${issue.authorLogin}`,
        at: issue.updatedAt,
        href: issue.htmlUrl,
        tone: 'amber',
      });
    }
  });

  for (const project of vercel.projects) {
    for (const dep of project.recentDeployments.slice(0, 3)) {
      items.push({
        id: `deploy:${dep.id}`,
        type: 'deploy',
        title: `${project.name} · ${dep.state}`,
        detail: dep.commitMessage || dep.commitBranch || 'Vercel deployment',
        at: dep.createdAt,
        href: dep.inspectorUrl || dep.url,
        tone: dep.state === 'READY' ? 'emerald' : dep.state === 'ERROR' ? 'red' : dep.state === 'BUILDING' ? 'amber' : 'cyan',
        meta: dep.commitSha || undefined,
      });
    }
  }

  for (const probe of uptime.probes) {
    // Stable id per url+status so polls don't flood the durable timeline
    items.push({
      id: `uptime:${probe.url}:${probe.status}`,
      type: 'uptime',
      title: `${probe.name}: ${probe.status}`,
      detail: `HTTP ${probe.statusCode ?? '—'} · ${probe.latencyMs ?? '—'} ms`,
      at: probe.checkedAt,
      href: probe.url,
      tone: probe.status === 'UP' ? 'emerald' : probe.status === 'DEGRADED' ? 'amber' : 'red',
    });
  }

  for (const alert of alerts.alerts.slice(0, 15)) {
    items.push({
      id: `alert:${alert.entityKey}:${alert.createdAt}`,
      type: 'alert',
      title: alert.title,
      detail: alert.detail,
      at: alert.recoveredAt || alert.createdAt,
      tone: alert.active ? 'red' : 'slate',
      meta: alert.active ? 'ACTIVE' : 'RECOVERED',
    });
  }

  for (const cmd of commands) {
    items.push({
      id: `jarvis:${cmd.commandId}`,
      type: 'jarvis',
      title: cmd.command,
      detail: cmd.message || cmd.status.toUpperCase(),
      at: cmd.updatedAt,
      href: cmd.link,
      tone:
        cmd.status === 'error'
          ? 'red'
          : cmd.status === 'answered' || cmd.status === 'local'
            ? 'emerald'
            : 'cyan',
      meta: cmd.source.toUpperCase(),
    });
  }

  // Merge live + durable history, then persist the snapshot (capped / TTL in history store)
  const byId = new Map<string, TimelineItem>();
  for (const item of [...items, ...persisted]) {
    const prev = byId.get(item.id);
    if (!prev || Date.parse(item.at) >= Date.parse(prev.at)) {
      byId.set(item.id, item);
    }
  }
  const merged = [...byId.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  await persistTimelineEvents(merged.slice(0, 200));

  return {
    items: merged.slice(0, 120),
    syncedAt: new Date().toISOString(),
  };
}
