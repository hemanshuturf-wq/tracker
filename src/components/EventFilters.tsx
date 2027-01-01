import { useState, useRef, useEffect, useMemo, memo } from 'react';
import type { EventType, TrackerEvent } from '../types';
import {
  ChevronDown,
  X,
  Search,
  SlidersHorizontal,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { clsx } from 'clsx';

export interface EventFiltersProps {
  filters: {
    eventTypes: EventType[];
    appLabel: string | null;
    dateRange: 'today' | 'yesterday' | '7d' | '30d' | 'all';
    search: string;
  };
  onChange: (filters: Partial<EventFiltersProps['filters']>) => void;
  events: TrackerEvent[];
}

const EVENT_TYPE_GROUPS = {
  Sessions: ['APP_SESSION_START', 'APP_SESSION_END'] as EventType[],
  Notifications: ['NOTIFICATION_POSTED'] as EventType[],
  'Calls & SMS': ['CALL_LOG', 'SMS_RECEIVED', 'SMS_SENT'] as EventType[],
  Packages: ['PACKAGE_ADDED', 'PACKAGE_REMOVED', 'PACKAGE_UPDATED'] as EventType[],
  System: ['INVENTORY_SNAPSHOT', 'DEVICE_BOOT', 'ACCESSIBILITY_EVENT'] as EventType[],
};

function EventFiltersComponent({ filters, onChange, events }: EventFiltersProps) {
  const [showTypes, setShowTypes] = useState(false);
  const [showApps, setShowApps] = useState(false);

  const typesRef = useRef<HTMLDivElement>(null);
  const appsRef = useRef<HTMLDivElement>(null);

  const uniqueApps = useMemo(() => {
    return Array.from(
      new Set(events.map((e) => e.appLabel).filter((v): v is string => Boolean(v))),
    ).sort();
  }, [events]);

  const toggleGroup = (groupTypes: EventType[]) => {
    const allSelected = groupTypes.every((t) => filters.eventTypes.includes(t));
    const next = allSelected
      ? filters.eventTypes.filter((t) => !groupTypes.includes(t))
      : [...new Set([...filters.eventTypes, ...groupTypes])];
    onChange({ eventTypes: next });
  };

  const isGroupSelected = (groupTypes: EventType[]) =>
    groupTypes.length > 0 && groupTypes.every((t) => filters.eventTypes.includes(t));

  const hasActiveFilters =
    filters.eventTypes.length > 0 ||
    filters.appLabel !== null ||
    filters.dateRange !== 'today' ||
    filters.search !== '';

  const clearAllFilters = () => {
    onChange({ eventTypes: [], appLabel: null, dateRange: 'today', search: '' });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (typesRef.current && !typesRef.current.contains(e.target as Node)) {
        setShowTypes(false);
      }
      if (appsRef.current && !appsRef.current.contains(e.target as Node)) {
        setShowApps(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="mb-4 space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Search events, apps, notifications, locks..."
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            className="input-field py-2 pl-9 pr-8 text-xs"
          />
          {filters.search && (
            <button
              onClick={() => onChange({ search: '' })}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-500 hover:bg-slate-800 hover:text-cyan-300"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date range pills */}
          <div className="inline-flex items-center rounded-lg border border-slate-800 bg-[#0a0e15] p-0.5">
            {(['today', 'yesterday', '7d', '30d', 'all'] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => onChange({ dateRange: range })}
                className={clsx(
                  'rounded-md px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider transition-colors',
                  filters.dateRange === range
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-500 hover:text-slate-200 border border-transparent',
                )}
              >
                {range === 'today' ? 'Today' : range === 'yesterday' ? 'Yest' : range}
              </button>
            ))}
          </div>

          {/* Types dropdown */}
          <div className="relative" ref={typesRef}>
            <button
              type="button"
              onClick={() => setShowTypes(!showTypes)}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors',
                filters.eventTypes.length > 0
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                  : 'border-slate-800 bg-[#0a0e15] text-slate-400 hover:border-slate-700 hover:text-slate-200',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Types</span>
              {filters.eventTypes.length > 0 && (
                <span className="rounded bg-cyan-500/25 px-1 text-[10px]">
                  {filters.eventTypes.length}
                </span>
              )}
              <ChevronDown className="h-3 w-3" />
            </button>

            {showTypes && (
              <div className="absolute right-0 z-30 mt-2 w-52 animate-slide-down-fade rounded-xl border border-slate-800 bg-[#0d1119] p-1.5 shadow-2xl">
                {Object.entries(EVENT_TYPE_GROUPS).map(([label, types]) => {
                  const active = isGroupSelected(types);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleGroup(types)}
                      className={clsx(
                        'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                        active
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'text-slate-300 hover:bg-slate-800/70',
                      )}
                    >
                      <span>{label}</span>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* App dropdown */}
          <div className="relative" ref={appsRef}>
            <button
              type="button"
              onClick={() => setShowApps(!showApps)}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors',
                filters.appLabel
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                  : 'border-slate-800 bg-[#0a0e15] text-slate-400 hover:border-slate-700 hover:text-slate-200',
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="max-w-[96px] truncate">{filters.appLabel ?? 'All apps'}</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {showApps && (
              <div className="absolute right-0 z-30 mt-2 max-h-60 w-52 overflow-y-auto animate-slide-down-fade rounded-xl border border-slate-800 bg-[#0d1119] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    onChange({ appLabel: null });
                    setShowApps(false);
                  }}
                  className={clsx(
                    'flex w-full rounded-lg px-2.5 py-1.5 text-left text-xs',
                    !filters.appLabel
                      ? 'bg-cyan-500/15 text-cyan-300'
                      : 'text-slate-300 hover:bg-slate-800/70',
                  )}
                >
                  All apps
                </button>
                {uniqueApps.map((app) => (
                  <button
                    key={app}
                    type="button"
                    onClick={() => {
                      onChange({ appLabel: app });
                      setShowApps(false);
                    }}
                    className={clsx(
                      'flex w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs',
                      filters.appLabel === app
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-300 hover:bg-slate-800/70',
                    )}
                  >
                    {app}
                  </button>
                ))}
              </div>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0a0e15] px-2.5 py-1.5 font-mono text-[11px] text-slate-400 hover:border-red-500/30 hover:text-red-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export const EventFilters = memo(EventFiltersComponent);
