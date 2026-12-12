import 'server-only';
import { getCloudflareStatus } from '@/lib/deployments/cloudflare';
import { getUptimeStatus } from '@/lib/deployments/uptime';
import { getVercelStatus } from '@/lib/deployments/vercel';
import { getRepositoryDetails, listRepositories } from '@/lib/github/client';
import { evaluateAlerts } from '@/lib/hud/alerts';
import type { BriefingResponse } from '@/lib/hud/types';
import { listJarvisCommands, listJarvisMissions } from '@/lib/jarvis/store';
import { getTimeOfDayGreeting } from '@/lib/jarvis/local-commands';
import { formatRelativeTime } from '@/lib/format';
import { OPERATOR_DISPLAY_NAME } from '@/lib/auth/types';

export async function buildBriefing(): Promise<BriefingResponse> {
  const greeting = getTimeOfDayGreeting(OPERATOR_DISPLAY_NAME);
  const [reposData, vercel, cloudflare, uptime, alerts, commands, missions] = await Promise.all([
    listRepositories(false).catch(() => null),
    getVercelStatus(false),
    getCloudflareStatus(false),
    getUptimeStatus(false),
    evaluateAlerts(false),
    listJarvisCommands(8),
    listJarvisMissions(5),
  ]);

  const repos = reposData?.repos ?? [];
  const since = Date.now() - 24 * 60 * 60 * 1000;

  // Sample recent commits for top active repos (cap to conserve API)
  const topRepos = [...repos].sort((a, b) => b.activityScore - a.activityScore).slice(0, 4);
  const details = await Promise.all(
    topRepos.map((repo) =>
      getRepositoryDetails(repo.owner, repo.name, false).catch(() => null),
    ),
  );

  const commitLines: string[] = [];
  let openPrs = 0;
  let openIssues = 0;
  let ciFail = 0;
  let ciPass = 0;

  details.forEach((detail, idx) => {
    const repo = topRepos[idx];
    if (!detail) return;
    openPrs += detail.pulls.length;
    openIssues += detail.issues.length;
    if (detail.ci.state === 'failure') ciFail += 1;
    if (detail.ci.state === 'success') ciPass += 1;
    const recent = detail.commits.filter((c) => c.date && Date.parse(c.date) >= since);
    if (recent.length > 0) {
      commitLines.push(
        `${repo.name}: ${recent.length} commit${recent.length === 1 ? '' : 's'} in 24h — latest "${recent[0].message}"`,
      );
    } else {
      commitLines.push(`${repo.name}: no commits in the last 24 hours`);
    }
  });

  for (const repo of repos) {
    if (repo.ciStatus === 'failure') ciFail += 1;
    if (repo.ciStatus === 'success') ciPass += 1;
  }

  const deployLines = [
    `Vercel: ${vercel.configured ? vercel.health.toUpperCase() : 'NOT CONFIGURED'} · ${vercel.projects.length} projects`,
    ...vercel.projects.slice(0, 4).map((p) => {
      const st = p.latestProduction?.state ?? 'UNKNOWN';
      return `  · ${p.name}: ${st}${p.latestProduction?.commitMessage ? ` — ${p.latestProduction.commitMessage}` : ''}`;
    }),
    `Cloudflare: ${cloudflare.configured ? cloudflare.health.toUpperCase() : 'NOT CONFIGURED'} · ${cloudflare.zones.length} zones / ${cloudflare.pages.length} pages / ${cloudflare.workers.length} workers`,
  ];

  const uptimeLines = uptime.probes.map(
    (p) =>
      `${p.name} (${p.host}): ${p.status} · HTTP ${p.statusCode ?? '—'} · ${p.latencyMs ?? '—'} ms`,
  );

  const alertLines =
    alerts.activeCount === 0
      ? ['No active alerts.']
      : alerts.alerts
          .filter((a) => a.active && !a.acknowledged)
          .slice(0, 6)
          .map((a) => `${a.title} — ${a.detail}`);

  const missionLines =
    missions.length === 0
      ? ['No active JARVIS missions.']
      : missions.slice(0, 5).map((m) => {
          const st = m.missionStatus ?? 'queued';
          const prog = typeof m.progress === 'number' ? ` ${m.progress}%` : '';
          return `${m.missionTitle || m.command}: ${st}${prog}`;
        });

  const jarvisLines =
    commands.length === 0
      ? ['No recent JARVIS commands.']
      : commands.slice(0, 5).map((c) => `${c.command} → ${c.status.toUpperCase()} (${formatRelativeTime(c.updatedAt)})`);

  const sections = [
    { title: 'Repositories (24h)', lines: commitLines.length ? commitLines : ['No repository telemetry available.'] },
    {
      title: 'Pull Requests & Issues',
      lines: [
        `${openPrs} open PRs and ${openIssues} open issues across sampled repos`,
        `CI snapshot: ${ciPass} passing · ${ciFail} failing (sampled/fleet)`,
      ],
    },
    { title: 'Deployments', lines: deployLines },
    { title: 'Uptime', lines: uptimeLines },
    { title: 'Active Alerts', lines: alertLines },
    { title: 'JARVIS Missions', lines: missionLines },
    { title: 'Recent Commands', lines: jarvisLines },
  ];

  const spokenParts = [
    greeting,
    alerts.activeCount > 0
      ? `You have ${alerts.activeCount} active alert${alerts.activeCount === 1 ? '' : 's'}.`
      : 'All monitored systems look calm.',
    uptime.probes.every((p) => p.status === 'UP')
      ? 'Tabwyn uptime probes are up.'
      : 'Some uptime probes need attention.',
    vercel.configured
      ? `Vercel fleet is ${vercel.health}.`
      : 'Vercel token is not configured.',
    missions.some((m) => m.missionStatus === 'working' || m.missionStatus === 'queued')
      ? 'You have JARVIS missions in progress.'
      : 'No JARVIS missions are currently running.',
  ];

  return {
    greeting,
    spoken: spokenParts.join(' '),
    generatedAt: new Date().toISOString(),
    sections,
  };
}
