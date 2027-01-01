import { useMemo, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  RefreshCw,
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
        {/* Screen Time */}
        <article className="surface-card p-5 w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-zinc-100">Screen time</h3>
              <p className="mt-0.5 text-xs text-zinc-500">Since 12:00 AM local time</p>
            </div>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
                aria-label="Refresh usage"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">
                {loading && !today ? (
                  '—'
                ) : (
                  <AnimatedCounter
                    value={today?.totalSeconds ?? 0}
                    format={(v) => formatDuration(Math.round(v))}
                  />
                )}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {today
                  ? `${apps.length} app${apps.length === 1 ? '' : 's'}${
                      (today.totalOpenCount || 0) > 0 ? ` · ${today.totalOpenCount} opens` : ''
                    }`
                  : 'No sync yet'}
              </p>
            </div>

            <div className="flex h-14 items-end gap-1.5 shrink-0" aria-label="7-day trend">
              {trend.map((day) => {
                const isToday = day.date === localDayKey;
                const heightPx = Math.max(3, Math.round((day.seconds / maxTrend) * 42));
                return (
                  <div
                    key={day.date}
                    className="flex w-4 flex-col items-center gap-1"
                    title={`${formatDuration(day.seconds)} · ${day.date}`}
                  >
                    <div
                      className={`w-full rounded-[2px] transition-colors ${
                        isToday ? 'bg-zinc-100' : 'bg-zinc-700 hover:bg-zinc-500'
                      }`}
                      style={{ height: `${heightPx}px` }}
                    />
                    <span
                      className={`font-mono text-[9px] uppercase ${
                        isToday ? 'text-zinc-200' : 'text-zinc-600'
                      }`}
                    >
                      {format(parseISO(day.date), 'EEEEE')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-zinc-800/80 pt-2">
            {error ? (
              <p className="py-4 text-xs text-red-400">{error}</p>
            ) : loading && !today ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="skeleton h-8 w-8 rounded-md" />
                    <div className="flex-1 space-y-1.5">
                      <div className="skeleton h-2.5 w-1/3 rounded" />
                      <div className="skeleton h-1.5 w-full rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : apps.length === 0 ? (
              <EmptyUsage
                title="No app usage recorded"
                detail="Usage resets at 12:00 AM local time."
              />
            ) : (
              <div className="divide-y divide-zinc-800/50">
                {visibleApps.map((app) => {
                  const pct = Math.max(2, Math.round((app.seconds / maxAppSeconds) * 100));
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="group flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-zinc-900/60 px-1.5 -mx-1.5 rounded-md"
                    >
                      <AppIcon packageName={app.packageName} appLabel={app.label} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium text-zinc-200 group-hover:text-white">
                            {app.label}
                          </span>
                          <span className="shrink-0 font-mono text-xs text-zinc-400 tabular-nums">
                            {formatDuration(app.seconds)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-zinc-300 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-300" />
                    </button>
                  );
                })}
                {apps.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllApps(!showAllApps)}
                    className="mt-2 w-full rounded-md border border-zinc-800 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
                  >
                    {showAllApps ? 'Show less' : `Show all ${apps.length} apps`}
                  </button>
                )}
              </div>
            )}
          </div>
        </article>

        {/* Data Usage */}
        <article className="surface-card p-5 w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-zinc-100">Data usage</h3>
              <p className="mt-0.5 text-xs text-zinc-500">Wi-Fi and cellular transfer</p>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <ArrowDown className="h-3 w-3 text-zinc-500" />
                {formatBytes(today?.totalRxBytes ?? 0)}
              </span>
              <span className="inline-flex items-center gap-1">
                <ArrowUp className="h-3 w-3 text-zinc-500" />
                {formatBytes(today?.totalTxBytes ?? 0)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">
                {loading && !today ? (
                  '—'
                ) : (
                  <AnimatedCounter
                    value={totalData}
                    format={(v) => formatBytes(Math.max(0, Math.round(v)))}
                  />
                )}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {hasSeparatedData
                  ? `Wi-Fi ${formatBytes(totalWifi)} · Cellular ${formatBytes(totalMobile)}`
                  : 'Combined RX + TX today'}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-zinc-800/80 pt-2">
            {dataApps.length === 0 ? (
              <EmptyUsage
                title="No data traffic recorded"
                detail="Per-app byte totals appear as the device syncs."
              />
            ) : (
              <div className="divide-y divide-zinc-800/50">
                {visibleDataApps.map((app) => {
                  const pct = Math.max(2, Math.round((app.totalBytes / maxAppBytes) * 100));
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="group flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-zinc-900/60 px-1.5 -mx-1.5 rounded-md"
                    >
                      <AppIcon packageName={app.packageName} appLabel={app.label} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium text-zinc-200 group-hover:text-white">
                            {app.label}
                          </span>
                          <span className="shrink-0 font-mono text-xs text-zinc-400 tabular-nums">
                            {formatBytes(app.totalBytes)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-zinc-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-300" />
                    </button>
                  );
                })}
                {dataApps.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllData(!showAllData)}
                    className="mt-2 w-full rounded-md border border-zinc-800 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
                  >
                    {showAllData ? 'Show less' : `Show all ${dataApps.length} apps`}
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
    <div className="py-8 text-center">
      <p className="text-xs font-medium text-zinc-400">{title}</p>
      <p className="mt-1 text-xs text-zinc-600">{detail}</p>
    </div>
  );
}
