import { useState, useRef, useEffect, useMemo, memo } from 'react';
import type { EventType, TrackerEvent } from '../types';
import { ChevronDown, X, Search, RotateCcw } from 'lucide-react';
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
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          placeholder="Search events..."
          value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })}
          className="input-field py-1.5 pl-8 pr-8 text-xs"
        />
        {filters.search && (
          <button
            onClick={() => onChange({ search: '' })}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-md border border-zinc-800 bg-[#0c0c0e] p-0.5">
          {(['today', 'yesterday', '7d', '30d', 'all'] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => onChange({ dateRange: range })}
              className={clsx(
                'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                filters.dateRange === range
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300',
              )}
            >
              {range === 'today' ? 'Today' : range === 'yesterday' ? 'Yest' : range}
            </button>
          ))}
        </div>

        <div className="relative" ref={typesRef}>
          <button
            type="button"
            onClick={() => setShowTypes(!showTypes)}
            className="btn-secondary py-1.5 px-2.5 text-xs"
          >
            <span>Types{filters.eventTypes.length > 0 ? ` (${filters.eventTypes.length})` : ''}</span>
            <ChevronDown className="h-3 w-3 text-zinc-500" />
          </button>

          {showTypes && (
            <div className="animate-panel-in absolute right-0 z-30 mt-1.5 w-48 rounded-lg border border-zinc-800 bg-[#111113] p-1 shadow-xl">
              {Object.entries(EVENT_TYPE_GROUPS).map(([label, types]) => {
                const active = isGroupSelected(types);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleGroup(types)}
                    className={clsx(
                      'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
                      active
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200',
                    )}
                  >
                    <span>{label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative" ref={appsRef}>
          <button
            type="button"
            onClick={() => setShowApps(!showApps)}
            className="btn-secondary py-1.5 px-2.5 text-xs"
          >
            <span className="max-w-[96px] truncate">{filters.appLabel ?? 'All apps'}</span>
            <ChevronDown className="h-3 w-3 text-zinc-500" />
          </button>

          {showApps && (
            <div className="animate-panel-in absolute right-0 z-30 mt-1.5 max-h-60 w-48 overflow-y-auto rounded-lg border border-zinc-800 bg-[#111113] p-1 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  onChange({ appLabel: null });
                  setShowApps(false);
                }}
                className={clsx(
                  'flex w-full rounded-md px-2.5 py-1.5 text-left text-xs',
                  !filters.appLabel
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200',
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
                    'flex w-full truncate rounded-md px-2.5 py-1.5 text-left text-xs',
                    filters.appLabel === app
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200',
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
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-zinc-400 hover:text-zinc-100"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

export const EventFilters = memo(EventFiltersComponent);
