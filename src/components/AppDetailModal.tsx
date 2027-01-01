import { useState } from 'react';
import { X, ArrowDown, ArrowUp } from 'lucide-react';
import type { AppUsageEntry } from '../types';
import AppIcon from './AppIcon';
import { formatBytes, formatDuration } from '../lib/format';

interface AppDetailModalProps {
  app: AppUsageEntry | null;
  onClose: () => void;
}

function formatHour(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function AppDetailModal({ app, onClose }: AppDetailModalProps) {
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  if (!app) return null;

  const hourly =
    app.hourlySeconds && app.hourlySeconds.length === 24
      ? app.hourlySeconds
      : Array(24).fill(0);

  const maxHourSeconds = Math.max(...hourly, 1);
  const wifiRx = app.wifiRxBytes || 0;
  const wifiTx = app.wifiTxBytes || 0;
  const wifiTotal = wifiRx + wifiTx;
  const mobileRx = app.mobileRxBytes || 0;
  const mobileTx = app.mobileTxBytes || 0;
  const mobileTotal = mobileRx + mobileTx;
  const totalBytes = (app.rxBytes || wifiRx + mobileRx) + (app.txBytes || wifiTx + mobileTx);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-panel-in relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-zinc-800 bg-[#111113] p-5 sm:p-6 space-y-5 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <AppIcon packageName={app.packageName} appLabel={app.label} size={38} />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{app.label}</h3>
              <p className="font-mono text-[11px] text-zinc-500 truncate">{app.packageName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs text-zinc-500">Screen time today</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-white tabular-nums">
              {formatDuration(app.seconds)}
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-400">
            {app.openCount ? `${app.openCount} opens` : 'Active'}
          </span>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#0c0c0e] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">Hourly breakdown</span>
            <span className="font-mono text-[11px] text-zinc-400">
              {selectedHour !== null
                ? `${formatHour(selectedHour)} · ${formatDuration(hourly[selectedHour])}`
                : 'Select bar'}
            </span>
          </div>

          <div className="h-24 flex items-end gap-1 pt-1">
            {hourly.map((sec, hour) => {
              const heightPct = maxHourSeconds > 0 ? Math.round((sec / maxHourSeconds) * 100) : 0;
              const isSelected = selectedHour === hour;
              return (
                <div
                  key={hour}
                  className="flex-1 h-full flex flex-col justify-end items-center cursor-pointer group"
                  onClick={() => setSelectedHour(selectedHour === hour ? null : hour)}
                  title={`${formatHour(hour)}: ${formatDuration(sec)}`}
                >
                  <div
                    className={`w-full rounded-t-[2px] transition-colors ${
                      isSelected
                        ? 'bg-zinc-100'
                        : sec > 0
                          ? 'bg-zinc-500 group-hover:bg-zinc-300'
                          : 'bg-zinc-800/70'
                    }`}
                    style={{ height: `${Math.max(heightPct, 4)}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex justify-between font-mono text-[9px] text-zinc-600">
            <span>00</span>
            <span>03</span>
            <span>06</span>
            <span>09</span>
            <span>12</span>
            <span>15</span>
            <span>18</span>
            <span>21</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-zinc-800 bg-zinc-800">
          {[
            { label: 'Foreground', value: formatDuration(app.seconds) },
            { label: 'Background', value: formatDuration(app.backgroundSeconds || 0) },
            { label: 'Opens', value: String(app.openCount || 0) },
            { label: 'Notifications', value: String(app.notificationCount || 0) },
          ].map((m) => (
            <div key={m.label} className="bg-[#0c0c0e] p-3">
              <p className="text-[11px] text-zinc-500">{m.label}</p>
              <p className="mt-1 font-mono text-sm font-medium text-zinc-100 tabular-nums">{m.value}</p>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-400">Network transfer</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-zinc-800 bg-[#0c0c0e] p-3 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Wi-Fi</span>
                <span className="font-mono font-medium text-zinc-100">{formatBytes(wifiTotal)}</span>
              </div>
              <div className="flex justify-between font-mono text-[10px] text-zinc-500 border-t border-zinc-800/80 pt-1.5">
                <span className="inline-flex items-center gap-1"><ArrowDown className="h-3 w-3" />{formatBytes(wifiRx)}</span>
                <span className="inline-flex items-center gap-1"><ArrowUp className="h-3 w-3" />{formatBytes(wifiTx)}</span>
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#0c0c0e] p-3 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Cellular</span>
                <span className="font-mono font-medium text-zinc-100">{formatBytes(mobileTotal)}</span>
              </div>
              <div className="flex justify-between font-mono text-[10px] text-zinc-500 border-t border-zinc-800/80 pt-1.5">
                <span className="inline-flex items-center gap-1"><ArrowDown className="h-3 w-3" />{formatBytes(mobileRx)}</span>
                <span className="inline-flex items-center gap-1"><ArrowUp className="h-3 w-3" />{formatBytes(mobileTx)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1 text-xs text-zinc-500">
            <span>Total</span>
            <span className="font-mono font-medium text-zinc-200">{formatBytes(totalBytes)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
