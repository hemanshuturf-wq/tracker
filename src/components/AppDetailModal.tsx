import { useState } from 'react';
import {
  X,
  Clock,
  Smartphone,
  Bell,
  Wifi,
  Radio,
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
} from 'lucide-react';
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

  const totalRx = app.rxBytes || wifiRx + mobileRx;
  const totalTx = app.txBytes || wifiTx + mobileTx;
  const totalBytes = totalRx + totalTx;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-800 bg-[#0d1119] p-5 sm:p-6 space-y-5 text-slate-100 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <AppIcon packageName={app.packageName} appLabel={app.label} size={40} />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white truncate">{app.label}</h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">{app.packageName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] font-semibold text-slate-500 uppercase tracking-[0.16em] mb-1">
              Screen Time Today
            </div>
            <div className="font-display text-3xl font-semibold text-white tracking-tight tabular-nums">
              {formatDuration(app.seconds)}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-300">
            <Smartphone className="w-3.5 h-3.5" />
            <span>{app.openCount ? `${app.openCount} opens` : 'Active'}</span>
          </span>
        </div>

        {/* 24-Hour Chart */}
        <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-mono text-[10px] font-semibold text-slate-300 uppercase tracking-[0.16em]">
                Hourly Telemetry (24h)
              </span>
            </div>
            <span className="font-mono text-[11px] text-cyan-300">
              {selectedHour !== null
                ? `${formatHour(selectedHour)}: ${formatDuration(hourly[selectedHour])}`
                : 'Select bar'}
            </span>
          </div>

          <div className="h-28 flex items-end gap-1 pt-2 pb-1">
            {hourly.map((sec, hour) => {
              const heightPct = maxHourSeconds > 0 ? Math.round((sec / maxHourSeconds) * 100) : 0;
              const isSelected = selectedHour === hour;
              return (
                <div
                  key={hour}
                  className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                  onClick={() => setSelectedHour(selectedHour === hour ? null : hour)}
                  title={`${formatHour(hour)}: ${formatDuration(sec)}`}
                >
                  <div
                    className={`w-full rounded-t-[2px] transition-all ${
                      isSelected
                        ? 'bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.6)]'
                        : sec > 0
                          ? 'bg-cyan-500/80 group-hover:bg-cyan-400'
                          : 'bg-slate-800 group-hover:bg-slate-700'
                    }`}
                    style={{ height: `${Math.max(heightPct, 4)}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex justify-between font-mono text-[9px] text-slate-500 px-0.5">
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

        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { icon: Clock, color: 'text-cyan-400', label: 'Foreground', value: formatDuration(app.seconds) },
            { icon: Activity, color: 'text-emerald-400', label: 'Background', value: formatDuration(app.backgroundSeconds || 0) },
            { icon: Smartphone, color: 'text-slate-300', label: 'Opens', value: `${app.openCount || 0}` },
            { icon: Bell, color: 'text-amber-400', label: 'Notifications', value: `${app.notificationCount || 0}` },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-800 bg-[#090d14] p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                <m.icon className={`w-3 h-3 ${m.color}`} />
                <span>{m.label}</span>
              </div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums">{m.value}</div>
            </div>
          ))}
        </div>

        {/* Network breakdown */}
        <div className="space-y-2.5">
          <div className="font-mono text-[10px] font-semibold text-slate-500 uppercase tracking-[0.16em]">
            Network Traffic
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
                  <Wifi className="w-3.5 h-3.5" />
                  Wi-Fi
                </span>
                <span className="font-mono text-xs font-semibold text-white">{formatBytes(wifiTotal)}</span>
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 pt-1.5 border-t border-slate-800">
                <span className="inline-flex items-center gap-1">
                  <ArrowDownToLine className="w-3 h-3 text-cyan-400" />
                  {formatBytes(wifiRx)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <ArrowUpFromLine className="w-3 h-3 text-amber-400" />
                  {formatBytes(wifiTx)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                  <Radio className="w-3.5 h-3.5" />
                  Cellular
                </span>
                <span className="font-mono text-xs font-semibold text-white">{formatBytes(mobileTotal)}</span>
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 pt-1.5 border-t border-slate-800">
                <span className="inline-flex items-center gap-1">
                  <ArrowDownToLine className="w-3 h-3 text-emerald-400" />
                  {formatBytes(mobileRx)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <ArrowUpFromLine className="w-3 h-3 text-amber-400" />
                  {formatBytes(mobileTx)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-3 py-2 font-mono text-[11px] text-slate-400">
            <span>TOTAL</span>
            <span className="font-semibold text-white">{formatBytes(totalBytes)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
