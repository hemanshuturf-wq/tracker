import React, { memo } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import {
  ChevronRight,
  MessageSquare,
  Phone,
  Mail,
  Bell,
  Monitor,
  Box,
  AlertTriangle,
  Database,
  Zap,
  PauseCircle,
  PlayCircle,
  Clock,
} from 'lucide-react';
import type { TrackerEvent, EventType } from '../types';
import AppIcon from './AppIcon';
import { clsx } from 'clsx';
import { parseExtra } from '../lib/parseExtra';

interface EventCardProps {
  event: TrackerEvent;
  onClick: () => void;
  index?: number;
}

const EVENT_CONFIG: Record<
  EventType,
  { badge: string; icon: React.ReactNode; label: string }
> = {
  APP_SESSION_START: {
    badge: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25',
    icon: <Monitor className="h-3 w-3" />,
    label: 'Session start',
  },
  APP_SESSION_END: {
    badge: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    icon: <Monitor className="h-3 w-3" />,
    label: 'Session end',
  },
  NOTIFICATION_POSTED: {
    badge: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    icon: <Bell className="h-3 w-3" />,
    label: 'Notification',
  },
  SMS_RECEIVED: {
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    icon: <MessageSquare className="h-3 w-3" />,
    label: 'SMS in',
  },
  SMS_SENT: {
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    icon: <Mail className="h-3 w-3" />,
    label: 'SMS out',
  },
  CALL_LOG: {
    badge: 'bg-orange-500/10 text-orange-300 border-orange-500/25',
    icon: <Phone className="h-3 w-3" />,
    label: 'Call',
  },
  PACKAGE_ADDED: {
    badge: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25',
    icon: <Box className="h-3 w-3" />,
    label: 'Installed',
  },
  PACKAGE_REMOVED: {
    badge: 'bg-red-500/10 text-red-300 border-red-500/25',
    icon: <Box className="h-3 w-3" />,
    label: 'Removed',
  },
  PACKAGE_UPDATED: {
    badge: 'bg-slate-500/15 text-slate-300 border-slate-500/25',
    icon: <Box className="h-3 w-3" />,
    label: 'Updated',
  },
  DEVICE_BOOT: {
    badge: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    icon: <Zap className="h-3 w-3" />,
    label: 'Boot',
  },
  INVENTORY_SNAPSHOT: {
    badge: 'bg-slate-500/15 text-slate-400 border-slate-700',
    icon: <Database className="h-3 w-3" />,
    label: 'Inventory',
  },
  ACCESSIBILITY_EVENT: {
    badge: 'bg-red-500/10 text-red-300 border-red-500/30',
    icon: <AlertTriangle className="h-3 w-3" />,
    label: 'Lock / Policy',
  },
  TRACKING_STOPPED: {
    badge: 'bg-red-500/10 text-red-300 border-red-500/30',
    icon: <PauseCircle className="h-3 w-3" />,
    label: 'Paused',
  },
  TRACKING_RESUMED: {
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    icon: <PlayCircle className="h-3 w-3" />,
    label: 'Resumed',
  },
};

function EventCardComponent({ event, onClick }: EventCardProps) {
  const config = EVENT_CONFIG[event.eventType] || {
    badge: 'bg-slate-500/15 text-slate-300 border-slate-700',
    icon: <AlertTriangle className="h-3 w-3" />,
    label: event.eventType.replace(/_/g, ' '),
  };

  const dateObj = new Date(event.observedAtUtc);
  const relativeTime = formatDistanceToNow(dateObj, { addSuffix: true });
  const exactTime = format(dateObj, 'HH:mm:ss');
  const hasBody = Boolean(event.body && event.body.trim().length > 0);
  const hasTitle = Boolean(event.title && event.title.trim().length > 0);
  const extra = parseExtra(event.extraJson);
  const isBlocked = extra?.action === 'app_lock_enforced';

  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'group relative w-full text-left flex items-start gap-3.5 rounded-xl border p-3.5 transition-all duration-150',
        isBlocked
          ? 'border-red-500/30 bg-red-500/[0.06] hover:border-red-400/50 hover:bg-red-500/[0.1]'
          : 'border-slate-800/80 bg-[#0d1119]/80 hover:border-cyan-500/30 hover:bg-[#121824]',
      )}
    >
      <div className="shrink-0 mt-0.5">
        <AppIcon
          packageName={event.packageName}
          appLabel={event.appLabel}
          size={36}
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
              isBlocked
                ? 'bg-red-500/15 text-red-300 border-red-500/40'
                : config.badge,
            )}
          >
            {config.icon}
            {isBlocked ? 'Blocked' : config.label}
          </span>
          <span className="truncate text-xs font-semibold text-slate-100">
            {event.appLabel || event.packageName || 'System'}
          </span>
          {event.durationSeconds !== null && event.durationSeconds > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-400">
              <Clock className="h-3 w-3" />
              {event.durationSeconds < 60
                ? `${event.durationSeconds}s`
                : `${Math.floor(event.durationSeconds / 60)}m ${event.durationSeconds % 60}s`}
            </span>
          )}
        </div>

        {(hasTitle || hasBody) && (
          <div className="space-y-0.5">
            {hasTitle && (
              <p className="truncate text-xs font-medium text-slate-200">{event.title}</p>
            )}
            {hasBody && (
              <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                {event.body}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
          <span>{exactTime}</span>
          <span>·</span>
          <span>{relativeTime}</span>
          {event.packageName && (
            <>
              <span className="hidden sm:inline">·</span>
              <span className="hidden truncate sm:inline text-slate-600">
                {event.packageName}
              </span>
            </>
          )}
        </div>
      </div>

      <ChevronRight className="h-4 w-4 shrink-0 self-center text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-400" />
    </button>
  );
}

const EventCard = memo(EventCardComponent);
export default EventCard;
