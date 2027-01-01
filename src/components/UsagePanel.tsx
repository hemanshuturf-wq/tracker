import { useMemo, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Clock3,
  RefreshCw,
  Wifi,
  Radio,
  ChevronRight,
  Smartphone,
} from 'lucide-react';
import type { AppUsageDoc, AppUsageEntry } from '../types';
import AppIcon from './AppIcon';
import { formatBytes, formatDuration } from '../lib/format';
import { dateKey, useLocalDayKey } from '../hooks/useUsageData';
import { AppDetailModal } from './AppDetailModal';
import { AnimatedCounter } from './AnimatedCounter';

interface UsagePanelProps {
  today: AppUsageDoc | null;
  history: AppUsageDoc[];
  loading: boolean;
  error: string | null;
  onRefresh?: () => void;
}

export default function UsagePanel({
  today,
  history,
  loading,
  error,
  onRefresh,
}: UsagePanelProps) {
  const [showAllApps, setShowAllApps] = useState(false);
  const [showAllData, setShowAllData] = useState(false);
  const [selectedApp, setSelectedApp] = useState<AppUsageEntry | null>(null);
  const localDayKey = useLocalDayKey();

  const apps = useMemo(
    () =>
      [...(today?.apps ?? [])]
        .filter((a) => a.seconds > 0 || (a.openCount || 0) > 0)
        .sort((a, b) => b.seconds - a.seconds),
    [today],
  );

  const dataApps = useMemo(
    () =>
      [...(today?.apps ?? [])]
        .map((app) => ({
          ...app,
          wifiTotal: (app.wifiRxBytes || 0) + (app.wifiTxBytes || 0),
          mobileTotal: (app.mobileRxBytes || 0) + (app.mobileTxBytes || 0),
          totalBytes: (app.rxBytes || 0) + (app.txBytes || 0),
        }))
        .filter((app) => app.totalBytes > 0)
        .sort((a, b) => b.totalBytes - a.totalBytes),
    [today],
  );

  const trend = useMemo(() => {
    void localDayKey;
    const secondsByDay = new Map<string, number>();
    for (const d of history) secondsByDay.set(d.date, d.totalSeconds);
    if (today) secondsByDay.set(today.date, today.totalSeconds);

    return Array.from({ length: 7 }, (_, index) => {
      const date = dateKey(subDays(new Date(), 6 - index));
      return { date, seconds: secondsByDay.get(date) ?? 0 };
    });
  }, [history, today, localDayKey]);

  const maxTrend = Math.max(1, ...trend.map((day) => day.seconds));
  const maxAppSeconds = Math.max(1, ...apps.map((app) => app.seconds));
  const maxAppBytes = Math.max(1, ...dataApps.map((app) => app.totalBytes));

  const visibleApps = showAllApps ? apps : apps.slice(0, 6);
  const visibleDataApps = showAllData ? dataApps : dataApps.slice(0, 6);

  const totalWifi = (today?.totalWifiRxBytes ?? 0) + (today?.totalWifiTxBytes ?? 0);
  const totalMobile = (today?.totalMobileRxBytes ?? 0) + (today?.totalMobileTxBytes ?? 0);
  const totalData = (today?.totalRxBytes ?? 0) + (today?.totalTxBytes ?? 0);
  const hasSeparatedData = totalWifi + totalMobile > 0;

  return (
    <>
      <section className="grid gap-4 lg:grid-cols-2 w-full max-w-full min-w-0">
        {/* Screen Time & App Usage */}
        <article className="surface-card p-5 sm:p-6 w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
                <Clock3 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-white">
                  Screen Time &amp; Sessions
                </h2>
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  Since 00:00 local time
                </p>
              </div>
            </div>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="rounded-lg border border-slate-800 bg-[#0a0e15] p-1.5 text-slate-400 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                aria-label="Refresh usage data"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-5 flex items-end justify-between gap-3 overflow-hidden">
            <div className="min-w-0 flex-1">
              <p className="font-display text-3xl sm:text-4xl font-semibold leading-none tracking-tight text-white truncate">
                {loading && !today ? (
                  '—'
                ) : (
                  <AnimatedCounter
                    value={today?.totalSeconds ?? 0}
                    format={(v) => formatDuration(Math.round(v))}
                  />
                )}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>
                  {today ? `${apps.length} app${apps.length === 1 ? '' : 's'}` : 'No sync yet'}
                </span>
                {today && (today.totalOpenCount || 0) > 0 && (
                  <>
                    <span className="text-slate-700">/</span>
                    <span className="inline-flex items-center gap-1 text-cyan-400">
                      <Smartphone className="h-3 w-3" />
                      {today.totalOpenCount} opens
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex h-16 items-end gap-1.5 shrink-0" aria-label="7-day trend">
              {trend.map((day) => {
                const isToday = day.date === localDayKey;
                const heightPx = Math.max(4, Math.round((day.seconds / maxTrend) * 48));
                return (
                  <div
                    key={day.date}
                    className="flex w-4 sm:w-5 flex-col items-center gap-1.5 group"
                    title={`${formatDuration(day.seconds)} · ${day.date}`}
                  >
                    <div
                      className={`w-full rounded-sm transition-all duration-300 ${
                        isToday
                          ? 'bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                          : 'bg-slate-700/80 group-hover:bg-cyan-500/60'
                      }`}
                      style={{ height: `${heightPx}px` }}
                    />
                    <span
                      className={`font-mono text-[9px] uppercase ${
                        isToday ? 'text-cyan-400 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {format(parseISO(day.date), 'EEEEE')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-slate-800/80 pt-3">
            {error ? (
              <p className="py-4 font-mono text-xs text-red-400">{error}</p>
            ) : loading && !today ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="skeleton h-8 w-8 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <div className="skeleton h-2.5 w-1/3 rounded" />
                      <div className="skeleton h-1.5 w-full rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : apps.length === 0 ? (
              <EmptyUsage
                title="No app usage recorded yet"
                detail="Counters reset at 00:00 local time. Active sessions stream automatically."
              />
            ) : (
              <div className="space-y-1">
                {visibleApps.map((app) => {
                  const pct = Math.max(2, Math.round((app.seconds / maxAppSeconds) * 100));
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="group w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-slate-800/50"
                    >
                      <AppIcon packageName={app.packageName} appLabel={app.label} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-slate-200 group-hover:text-white">
                            {app.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-medium text-cyan-300 tabular-nums">
                            {formatDuration(app.seconds)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-400" />
                    </button>
                  );
                })}
                {apps.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllApps(!showAllApps)}
                    className="mt-2 w-full rounded-lg border border-slate-800 bg-[#0a0e15] py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400 transition-colors hover:border-cyan-500/30 hover:text-cyan-300"
                  >
                    {showAllApps ? 'Show less' : `View all ${apps.length} apps`}
                  </button>
                )}
              </div>
            )}
          </div>
        </article>

        {/* Network & Data Usage */}
        <article className="surface-card p-5 sm:p-6 w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-white">
                  Network &amp; Throughput
                </h2>
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  Wi-Fi &amp; cellular breakdown
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <ArrowDownToLine className="h-3 w-3 text-cyan-400" />
                {formatBytes(today?.totalRxBytes ?? 0)}
              </span>
              <span className="inline-flex items-center gap-1">
                <ArrowUpFromLine className="h-3 w-3 text-amber-400" />
                {formatBytes(today?.totalTxBytes ?? 0)}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-3xl sm:text-4xl font-semibold leading-none tracking-tight text-white">
                {loading && !today ? (
                  '—'
                ) : (
                  <AnimatedCounter
                    value={totalData}
                    format={(v) => formatBytes(Math.max(0, Math.round(v)))}
                  />
                )}
              </p>
              <p className="mt-2 font-mono text-[11px] text-slate-400">
                {hasSeparatedData
                  ? 'Split by transport interface'
                  : 'Combined RX + TX today'}
              </p>
            </div>

            {hasSeparatedData && (
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-[10px] text-cyan-300">
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="h-3 w-3" />
                    {formatBytes(totalWifi)}
                  </span>
                </div>
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10px] text-emerald-300">
                  <span className="inline-flex items-center gap-1">
                    <Radio className="h-3 w-3" />
                    {formatBytes(totalMobile)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-slate-800/80 pt-3">
            {dataApps.length === 0 ? (
              <EmptyUsage
                title="No data traffic recorded"
                detail="Per-app Wi-Fi and mobile byte totals appear as the device syncs."
              />
            ) : (
              <div className="space-y-1">
                {visibleDataApps.map((app) => {
                  const pct = Math.max(2, Math.round((app.totalBytes / maxAppBytes) * 100));
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="group w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-slate-800/50"
                    >
                      <AppIcon packageName={app.packageName} appLabel={app.label} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-slate-200 group-hover:text-white">
                            {app.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-medium text-emerald-300 tabular-nums">
                            {formatBytes(app.totalBytes)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                    </button>
                  );
                })}
                {dataApps.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllData(!showAllData)}
                    className="mt-2 w-full rounded-lg border border-slate-800 bg-[#0a0e15] py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400 transition-colors hover:border-emerald-500/30 hover:text-emerald-300"
                  >
                    {showAllData ? 'Show less' : `View all ${dataApps.length} apps`}
                  </button>
                )}
              </div>
            )}
          </div>
        </article>
      </section>

      <AppDetailModal app={selectedApp} onClose={() => setSelectedApp(null)} />
    </>
  );
}

function EmptyUsage({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 px-4 py-8 text-center">
      <p className="text-xs font-medium text-slate-300">{title}</p>
      <p className="mt-1 max-w-xs text-[11px] text-slate-500">{detail}</p>
    </div>
  );
}
