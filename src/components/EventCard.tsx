import { memo } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import type { TrackerEvent, EventType } from '../types';
import AppIcon from './AppIcon';
import { parseExtra } from '../lib/parseExtra';

interface EventCardProps {
  event: TrackerEvent;
  onClick: () => void;
  index?: number;
}

const EVENT_LABELS: Record<EventType, string> = {
  APP_SESSION_START: 'Session',
  APP_SESSION_END: 'Session',
  NOTIFICATION_POSTED: 'Notification',
  SMS_RECEIVED: 'SMS received',
  SMS_SENT: 'SMS sent',
  CALL_LOG: 'Call',
  PACKAGE_ADDED: 'Installed',
  PACKAGE_REMOVED: 'Removed',
  PACKAGE_UPDATED: 'Updated',
  DEVICE_BOOT: 'Boot',
  INVENTORY_SNAPSHOT: 'Inventory',
  ACCESSIBILITY_EVENT: 'Policy',
  TRACKING_STOPPED: 'Paused',
  TRACKING_RESUMED: 'Resumed',
};

function EventCardComponent({ event, onClick }: EventCardProps) {
  const dateObj = new Date(event.observedAtUtc);
  const relativeTime = formatDistanceToNow(dateObj, { addSuffix: true });
  const exactTime = format(dateObj, 'HH:mm:ss');
  const hasBody = Boolean(event.body && event.body.trim().length > 0);
  const hasTitle = Boolean(event.title && event.title.trim().length > 0);
  const extra = parseExtra(event.extraJson);
  const isBlocked = extra?.action === 'app_lock_enforced';
  const label = isBlocked
    ? 'Blocked'
    : EVENT_LABELS[event.eventType] || event.eventType.replace(/_/g, ' ');

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-start gap-3.5 rounded-lg border border-zinc-800/80 bg-[#111113] p-3.5 text-left transition-colors hover:border-zinc-700 hover:bg-[#161618]"
    >
      <div className="shrink-0 mt-0.5">
        <AppIcon packageName={event.packageName} appLabel={event.appLabel} size={32} />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[13px] font-medium text-zinc-100 truncate">
            {event.appLabel || event.packageName || 'System'}
          </span>
          <span className="text-zinc-700">·</span>
          <span
            className={`inline-flex items-center gap-1.5 text-xs ${
              isBlocked ? 'text-red-400 font-medium' : 'text-zinc-400'
            }`}
          >
            {isBlocked && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
            {label}
          </span>
          {event.durationSeconds !== null && event.durationSeconds > 0 && (
            <>
              <span className="text-zinc-700">·</span>
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                {event.durationSeconds < 60
                  ? `${event.durationSeconds}s`
                  : `${Math.floor(event.durationSeconds / 60)}m ${event.durationSeconds % 60}s`}
              </span>
            </>
          )}
        </div>

        {(hasTitle || hasBody) && (
          <div className="space-y-0.5">
            {hasTitle && (
              <p className="truncate text-xs text-zinc-300">{event.title}</p>
            )}
            {hasBody && (
              <p className="line-clamp-2 text-xs leading-relaxed text-zinc-500">
                {event.body}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-0.5 font-mono text-[10px] text-zinc-600 tabular-nums">
          <span>{exactTime}</span>
          <span>·</span>
          <span>{relativeTime}</span>
          {event.packageName && (
            <>
              <span className="hidden sm:inline">·</span>
              <span className="hidden truncate sm:inline">{event.packageName}</span>
            </>
          )}
        </div>
      </div>

      <ChevronRight className="h-4 w-4 shrink-0 self-center text-zinc-700 transition-colors group-hover:text-zinc-400" />
    </button>
  );
}

const EventCard = memo(EventCardComponent);
export default EventCard;
