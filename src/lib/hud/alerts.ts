import 'server-only';
import { getCloudflareStatus } from '@/lib/deployments/cloudflare';
import { getUptimeStatus } from '@/lib/deployments/uptime';
import { getVercelStatus } from '@/lib/deployments/vercel';
import { listRepositories } from '@/lib/github/client';
import {
  appendAlertHistory,
  listAlertHistory,
  loadAlertState,
  recordUptimeSample,
  recordVercelHealthSample,
  saveAlertState,
} from '@/lib/hud/history';
import type { AlertsResponse, HudAlert } from '@/lib/hud/types';

function makeAlert(partial: Omit<HudAlert, 'acknowledged' | 'active' | 'recoveredAt'> & {
  acknowledged?: boolean;
  active?: boolean;
  recoveredAt?: string | null;
}): HudAlert {
  return {
    ...partial,
    acknowledged: partial.acknowledged ?? false,
    active: partial.active ?? true,
    recoveredAt: partial.recoveredAt ?? null,
  };
}

export async function evaluateAlerts(force = false): Promise<AlertsResponse> {
  const [reposData, vercel, cloudflare, uptime] = await Promise.all([
    listRepositories(force).catch(() => null),
    getVercelStatus(force),
    getCloudflareStatus(force),
    getUptimeStatus(force),
  ]);

  // Record history samples opportunistically
  await Promise.all(
    uptime.probes.map((probe) =>
      recordUptimeSample(probe.url, probe.latencyMs, probe.statusCode),
    ),
  );
  const vercelScore =
    vercel.health === 'ok' ? 100 : vercel.health === 'building' ? 70 : vercel.health === 'degraded' ? 40 : vercel.health === 'error' ? 0 : 50;
  await recordVercelHealthSample(vercelScore, vercel.health);

  const existing = await loadAlertState();
  const now = new Date().toISOString();
  const seenActive = new Set<string>();
  const historyDelta: HudAlert[] = [];

  const activate = (alert: HudAlert) => {
    seenActive.add(alert.entityKey);
    const prev = existing.get(alert.entityKey);
    if (prev && prev.active) {
      // Keep original createdAt / acknowledged for dedupe — no new speak/history row
      existing.set(alert.entityKey, {
        ...prev,
        title: alert.title,
        detail: alert.detail,
        spoken: alert.spoken,
        severity: alert.severity,
        active: true,
        recoveredAt: null,
      });
      return;
    }
    const next: HudAlert = {
      ...alert,
      createdAt: now,
      acknowledged: false,
      active: true,
      recoveredAt: null,
    };
    existing.set(alert.entityKey, next);
    historyDelta.push(next);
  };

  for (const repo of reposData?.repos ?? []) {
    if (repo.ciStatus === 'failure') {
      activate(
        makeAlert({
          id: `ci:${repo.fullName}`,
          entityKey: `ci:${repo.fullName}`,
          source: 'ci',
          severity: 'critical',
          title: `CI failing · ${repo.name}`,
          detail: repo.ciSummary || 'Default branch checks are failing.',
          spoken: `Alert: continuous integration is failing on ${repo.name}.`,
          createdAt: now,
        }),
      );
    }
  }

  for (const project of vercel.projects) {
    const state = project.latestProduction?.state;
    if (state === 'ERROR') {
      activate(
        makeAlert({
          id: `vercel:${project.id}`,
          entityKey: `vercel:${project.id}`,
          source: 'vercel',
          severity: 'critical',
          title: `Vercel ERROR · ${project.name}`,
          detail: project.latestProduction?.commitMessage || 'Production deployment failed.',
          spoken: `Alert: Vercel production deployment for ${project.name} is in error.`,
          createdAt: now,
        }),
      );
    }
  }

  if (cloudflare.configured && cloudflare.health === 'error') {
    activate(
      makeAlert({
        id: 'cloudflare:fleet',
        entityKey: 'cloudflare:fleet',
        source: 'cloudflare',
        severity: 'warning',
        title: 'Cloudflare fleet fault',
        detail: cloudflare.error || cloudflare.warnings[0] || 'Cloudflare API reported errors.',
        spoken: 'Alert: Cloudflare edge telemetry reports a fault.',
        createdAt: now,
      }),
    );
  }
  for (const zone of cloudflare.zones) {
    if (zone.paused || zone.status !== 'active') {
      activate(
        makeAlert({
          id: `cloudflare:zone:${zone.id}`,
          entityKey: `cloudflare:zone:${zone.id}`,
          source: 'cloudflare',
          severity: 'warning',
          title: `Zone issue · ${zone.name}`,
          detail: zone.paused ? 'Zone is paused.' : `Zone status: ${zone.status}`,
          spoken: `Alert: Cloudflare zone ${zone.name} needs attention.`,
          createdAt: now,
        }),
      );
    }
  }

  for (const probe of uptime.probes) {
    if (probe.status === 'DOWN') {
      activate(
        makeAlert({
          id: `uptime:${probe.url}`,
          entityKey: `uptime:${probe.url}`,
          source: 'uptime',
          severity: 'critical',
          title: `DOWN · ${probe.name}`,
          detail: probe.error || `HTTP ${probe.statusCode ?? '—'} · ${probe.host}`,
          spoken: `Alert: ${probe.name} is down.`,
          createdAt: now,
        }),
      );
    } else if (probe.status === 'DEGRADED') {
      activate(
        makeAlert({
          id: `uptime-degraded:${probe.url}`,
          entityKey: `uptime-degraded:${probe.url}`,
          source: 'uptime',
          severity: 'warning',
          title: `DEGRADED · ${probe.name}`,
          detail: `${probe.latencyMs ?? '—'} ms · HTTP ${probe.statusCode ?? '—'}`,
          spoken: `Alert: ${probe.name} is degraded.`,
          createdAt: now,
        }),
      );
    }
  }

  // Mark recoveries for previously active alerts no longer seen
  for (const [key, alert] of existing.entries()) {
    if (alert.active && !seenActive.has(key)) {
      const recovered: HudAlert = {
        ...alert,
        active: false,
        recoveredAt: now,
      };
      existing.set(key, recovered);
      historyDelta.push(recovered);
    }
  }

  const mode = await saveAlertState(existing);
  if (historyDelta.length > 0) {
    await appendAlertHistory(historyDelta);
  }

  const live = [...existing.values()];
  const archived = await listAlertHistory(80);
  const byKey = new Map<string, HudAlert>();
  for (const alert of [...live, ...archived]) {
    const stamp = `${alert.entityKey}:${alert.createdAt}:${alert.recoveredAt ?? ''}`;
    if (!byKey.has(stamp)) byKey.set(stamp, alert);
  }
  const alerts = [...byKey.values()].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  return {
    alerts: alerts.slice(0, 80),
    activeCount: live.filter((a) => a.active && !a.acknowledged).length,
    syncedAt: now,
    storage: mode,
  };
}

export async function acknowledgeAlert(alertId: string): Promise<AlertsResponse> {
  const existing = await loadAlertState();
  const alert = existing.get(alertId) || [...existing.values()].find((a) => a.id === alertId);
  if (alert) {
    existing.set(alert.entityKey, { ...alert, acknowledged: true });
    await saveAlertState(existing);
  }
  return evaluateAlerts(false);
}
