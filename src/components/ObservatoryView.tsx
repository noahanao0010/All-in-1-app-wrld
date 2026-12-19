import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { formatBytes, formatUptime } from '../lib/engine';
import type { MonitoringOverview, ProjectRecord } from '../lib/types';
import { HealthText, WORLD_IMAGES, WorldImage } from './WorldAssets';

interface AppProbeResult {
  projectId: string;
  name: string;
  slug: string;
  label: 'Healthy' | 'Attention Needed' | 'Offline' | 'Unknown';
  detail: string;
  latencyMs: number | null;
}

export function ObservatoryView({
  projects,
  monitoring,
  onRefresh,
  onOpenProject,
}: {
  projects: ProjectRecord[];
  monitoring: MonitoringOverview | null;
  onRefresh: () => Promise<void>;
  onOpenProject: (project: ProjectRecord) => void;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [probes, setProbes] = useState<AppProbeResult[]>([]);

  async function runProbes() {
    const active = projects.filter((p) => p.status !== 'archived').slice(0, 12);
    const results = await Promise.all(
      active.map(async (p) => {
        try {
          const r = await api.checkProjectHealth(p.slug);
          return {
            projectId: p.id,
            name: p.name,
            slug: p.slug,
            label: r.label,
            detail: r.detail,
            latencyMs: r.latencyMs,
          };
        } catch {
          return {
            projectId: p.id,
            name: p.name,
            slug: p.slug,
            label: 'Unknown' as const,
            detail: 'Health probe unavailable.',
            latencyMs: null,
          };
        }
      }),
    );
    setProbes(results);
  }

  useEffect(() => {
    void runProbes();
  }, [projects.length]);

  async function handleRefreshAll() {
    setRefreshing(true);
    try {
      await Promise.all([onRefresh(), runProbes()]);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="world-panel overflow-hidden rounded-2xl">
        <div className="grid items-stretch md:grid-cols-12">
          <div className="flex flex-col justify-center p-6 md:col-span-7">
            <p className="text-xs font-semibold text-[#0D8078]">Observatory · System Health</p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Check everything at a glance</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6474] max-w-[52ch]">
              Live measurements directly from the server hosting NAO ONE right now—no invented graphs or simulated numbers.
            </p>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="world-btn-secondary mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Checking...' : 'Refresh Metrics & Probes'}</span>
            </button>
          </div>
          <div className="min-h-[160px] md:col-span-5">
            <WorldImage
              src={WORLD_IMAGES.observatory}
              alt="Twilight pixel art hilltop observatory dome"
              className="h-full w-full"
            />
          </div>
        </div>
      </section>

      {/* Real Server Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Overall Health</div>
          <div className="mt-2 text-2xl font-bold">
            <HealthText label={monitoring?.healthLabel || 'Unknown'} />
          </div>
          <div className="mt-1 text-xs text-[#5C6474]">
            {monitoring ? `${monitoring.liveHostedCount} live static app(s)` : 'Connecting...'}
          </div>
        </div>

        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">CPU Usage</div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {monitoring ? `${monitoring.cpuPercent}%` : '—'}
          </div>
          <div className="mt-1 text-xs tabular-nums text-[#5C6474]">
            {monitoring ? `${monitoring.cpuCores} core(s) · Load ${monitoring.loadAverage[0]}` : '—'}
          </div>
        </div>

        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Memory</div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {monitoring ? `${monitoring.memoryPercent}%` : '—'}
          </div>
          <div className="mt-1 text-xs tabular-nums text-[#5C6474]">
            {monitoring
              ? `${formatBytes(monitoring.memoryUsedBytes)} / ${formatBytes(monitoring.memoryTotalBytes)}`
              : '—'}
          </div>
        </div>

        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Storage & Uptime</div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {monitoring?.diskPercent !== null && monitoring?.diskPercent !== undefined
              ? `${monitoring.diskPercent}%`
              : '—'}
          </div>
          <div className="mt-1 text-xs tabular-nums text-[#5C6474]">
            {monitoring ? `Up ${formatUptime(monitoring.uptimeSeconds)}` : '—'}
          </div>
        </div>
      </div>

      {/* Real History Chart */}
      <div className="world-panel rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Sampled CPU & Memory History</h2>
            <p className="text-xs text-[#5C6474]">
              Recorded every 10 seconds from live server telemetry.
            </p>
          </div>
          {monitoring && (
            <span className="font-mono text-xs text-[#5C6474] tabular-nums">
              {monitoring.platform} · {monitoring.nodeVersion}
            </span>
          )}
        </div>
        <div className="mt-4 h-64 w-full">
          {monitoring && monitoring.history.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monitoring.history} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBE6DA" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5C6474' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#5C6474' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DFD8C8',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cpuPercent"
                  name="CPU %"
                  stroke="#1D5BD6"
                  fill="#1D5BD6"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="memoryPercent"
                  name="Memory %"
                  stroke="#0D8078"
                  fill="#0D8078"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-[#5C6474]">
              Gathering initial live samples...
            </div>
          )}
        </div>
      </div>

      {/* Application Health Probes */}
      <div className="world-panel rounded-xl p-6">
        <h2 className="text-base font-bold">Application Health Checks</h2>
        {probes.length === 0 ? (
          <p className="mt-3 text-sm text-[#5C6474]">
            Add a project in Workshop to monitor its live health here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#DFD8C8] text-xs text-[#5C6474]">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Application</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 pr-4 font-semibold">Check Detail</th>
                  <th className="py-2.5 font-semibold text-right">Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DA]">
                {probes.map((probe) => {
                  const proj = projects.find((p) => p.id === probe.projectId);
                  return (
                    <tr key={probe.projectId}>
                      <td className="py-3 pr-4 font-semibold">
                        <button
                          type="button"
                          onClick={() => proj && onOpenProject(proj)}
                          className="hover:text-[#1D5BD6] hover:underline"
                        >
                          {probe.name}
                        </button>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <HealthText label={probe.label} />
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#5C6474]">{probe.detail}</td>
                      <td className="py-3 text-right font-mono text-xs tabular-nums text-[#5C6474]">
                        {probe.latencyMs !== null ? `${probe.latencyMs} ms` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
