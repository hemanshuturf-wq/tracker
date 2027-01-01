import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { TrackerEvent } from '../types';
import Header from '../components/Header';
import { ChevronLeft, Copy, AlertCircle, Check } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import AppIcon from '../components/AppIcon';

interface FieldConfig {
  key: keyof TrackerEvent;
  label: string;
  copyable?: boolean;
  monospace?: boolean;
  date?: boolean;
  number?: boolean;
  json?: boolean;
  optional?: boolean;
}

const FIELD_CONFIG: FieldConfig[] = [
  { key: 'eventId', label: 'Event ID', copyable: true, monospace: true },
  { key: 'deviceId', label: 'Device ID', copyable: true, monospace: true },
  { key: 'eventType', label: 'Type', monospace: true },
  { key: 'packageName', label: 'Package', copyable: true, monospace: true, optional: true },
  { key: 'appLabel', label: 'Application', optional: true },
  { key: 'observedAtUtc', label: 'Observed at', date: true },
  { key: 'sessionStartUtc', label: 'Session start', date: true, optional: true },
  { key: 'sessionEndUtc', label: 'Session end', date: true, optional: true },
  { key: 'durationSeconds', label: 'Duration', number: true, optional: true },
  { key: 'title', label: 'Title', optional: true },
  { key: 'body', label: 'Body', optional: true },
  { key: 'extraJson', label: 'Metadata', json: true, optional: true },
  { key: 'schemaVersion', label: 'Schema', number: true },
  { key: 'syncedByUid', label: 'Synced UID', copyable: true, monospace: true },
];

function formatValue(event: TrackerEvent, field: FieldConfig): { value: string; isEmpty: boolean } {
  const val = event[field.key];
  if (val === null || val === undefined || val === '') return { value: '—', isEmpty: true };
  if (field.date) {
    const date = new Date(val as number);
    return {
      value: `${format(date, 'yyyy-MM-dd HH:mm:ss')} (${formatDistanceToNow(date, { addSuffix: true })})`,
      isEmpty: false,
    };
  }
  if (field.number) {
    const n = val as number;
    if (field.key === 'schemaVersion') return { value: `v${n}`, isEmpty: false };
    if (n < 60) return { value: `${n}s`, isEmpty: false };
    if (n < 3600) return { value: `${Math.floor(n / 60)}m ${n % 60}s`, isEmpty: false };
    return { value: `${Math.floor(n / 3600)}h ${Math.floor((n % 3600) / 60)}m`, isEmpty: false };
  }
  if (field.json) {
    try {
      return { value: JSON.stringify(JSON.parse(val as string), null, 2), isEmpty: false };
    } catch {
      return { value: String(val), isEmpty: false };
    }
  }
  return { value: String(val), isEmpty: false };
}

export default function EventDetailPage() {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<TrackerEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const isParth =
    user?.uid === 'dicrDfK5OphttPlhKs5rBVUqNnC3' ||
    user?.email?.toLowerCase() === 'parth@gmail.com';
  const partnerName = isParth ? 'Amisha' : 'Parth';

  useEffect(() => {
    if (!id) {
      setError('Missing event identifier.');
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        const snap = await getDoc(doc(db, 'events', id));
        if (!snap.exists()) {
          setError('Event not found.');
        } else {
          setEvent({ id: snap.id, ...(snap.data() as Omit<TrackerEvent, 'id'>) });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load event.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [id]);

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedField(key);
    window.setTimeout(() => setCopiedField(null), 1600);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Header partnerName={partnerName} connectionStatus="connected" />

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-24 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn-secondary mb-6 text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back
        </button>

        {loading ? (
          <div className="surface-card p-10 text-center text-xs text-zinc-500">
            Loading event…
          </div>
        ) : error ? (
          <div className="surface-card p-5 flex items-center gap-2.5 text-red-400 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : event ? (
          <div className="surface-card overflow-hidden">
            <div className="flex items-center gap-3.5 border-b border-zinc-800 px-5 py-4">
              <AppIcon packageName={event.packageName} appLabel={event.appLabel} size={40} />
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-zinc-500">{event.eventType}</p>
                <h1 className="text-lg font-semibold text-white truncate">
                  {event.appLabel || event.packageName || 'System Event'}
                </h1>
              </div>
            </div>

            <div className="divide-y divide-zinc-800/70">
              {FIELD_CONFIG.map((field) => {
                const { value, isEmpty } = formatValue(event, field);
                if (field.optional && isEmpty) return null;
                return (
                  <div
                    key={field.key}
                    className="grid gap-1.5 px-5 py-3 sm:grid-cols-[160px_1fr] items-start"
                  >
                    <span className="text-xs text-zinc-500">{field.label}</span>
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      {field.json ? (
                        <pre className="w-full overflow-x-auto rounded-md border border-zinc-800 bg-[#0c0c0e] p-3 font-mono text-[11px] text-zinc-300">
                          {value}
                        </pre>
                      ) : (
                        <span
                          className={`break-all text-xs ${
                            field.monospace ? 'font-mono text-zinc-200' : 'text-zinc-200'
                          }`}
                        >
                          {value}
                        </span>
                      )}
                      {field.copyable && !isEmpty && (
                        <button
                          type="button"
                          onClick={() => handleCopy(field.key, value)}
                          className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                          title="Copy"
                        >
                          {copiedField === field.key ? (
                            <Check className="h-3.5 w-3.5 text-zinc-200" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
