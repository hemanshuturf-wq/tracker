import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { TrackerEvent } from '../types';
import Header from '../components/Header';
import {
  ChevronLeft,
  Copy,
  AlertCircle,
  CheckCircle2,
  Clock,
  Smartphone,
  Tag,
  Hash,
  Globe,
  Database,
  FileText,
  User,
  Shield,
  Layers,
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import AppIcon from '../components/AppIcon';
import { AmbientSignalCanvas } from '../components/AmbientSignalCanvas';

interface FieldConfig {
  key: keyof TrackerEvent;
  label: string;
  icon: React.ReactNode;
  copyable?: boolean;
  monospace?: boolean;
  date?: boolean;
  number?: boolean;
  json?: boolean;
  optional?: boolean;
}

const FIELD_CONFIG: FieldConfig[] = [
  { key: 'eventId', label: 'Event ID', icon: <Hash className="h-3.5 w-3.5" />, copyable: true, monospace: true },
  { key: 'deviceId', label: 'Device ID', icon: <Smartphone className="h-3.5 w-3.5" />, copyable: true, monospace: true },
  { key: 'eventType', label: 'Type', icon: <Tag className="h-3.5 w-3.5" />, monospace: true },
  { key: 'packageName', label: 'Package', icon: <Globe className="h-3.5 w-3.5" />, copyable: true, monospace: true, optional: true },
  { key: 'appLabel', label: 'Application', icon: <Layers className="h-3.5 w-3.5" />, optional: true },
  { key: 'observedAtUtc', label: 'Observed at', icon: <Clock className="h-3.5 w-3.5" />, date: true },
  { key: 'sessionStartUtc', label: 'Session start', icon: <Clock className="h-3.5 w-3.5" />, date: true, optional: true },
  { key: 'sessionEndUtc', label: 'Session end', icon: <Clock className="h-3.5 w-3.5" />, date: true, optional: true },
  { key: 'durationSeconds', label: 'Duration', icon: <Clock className="h-3.5 w-3.5" />, number: true, optional: true },
  { key: 'title', label: 'Title', icon: <FileText className="h-3.5 w-3.5" />, optional: true },
  { key: 'body', label: 'Body', icon: <FileText className="h-3.5 w-3.5" />, optional: true },
  { key: 'extraJson', label: 'Metadata JSON', icon: <Database className="h-3.5 w-3.5" />, json: true, optional: true },
  { key: 'schemaVersion', label: 'Schema', icon: <Shield className="h-3.5 w-3.5" />, number: true },
  { key: 'syncedByUid', label: 'Synced UID', icon: <User className="h-3.5 w-3.5" />, copyable: true, monospace: true },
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
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  return (
    <div className="relative min-h-screen bg-[#07090d] text-slate-100 bg-grid-pattern">
      <AmbientSignalCanvas variant="dashboard" className="fixed inset-0 h-full w-full opacity-40" />
      <Header partnerName={partnerName} connectionStatus="connected" />

      <main className="relative z-10 mx-auto max-w-4xl px-4 pb-16 pt-24 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn-secondary mb-6 font-mono text-[11px] uppercase tracking-wider"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back to timeline
        </button>

        {loading ? (
          <div className="surface-card p-10 text-center font-mono text-xs text-slate-400">
            Loading event record…
          </div>
        ) : error ? (
          <div className="surface-card border-red-500/30 bg-red-500/10 p-6 flex items-center gap-3 text-red-300 text-sm">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : event ? (
          <div className="surface-card overflow-hidden">
            <div className="flex items-center gap-4 border-b border-slate-800 bg-[#0a0e15] px-6 py-5">
              <AppIcon packageName={event.packageName} appLabel={event.appLabel} size={46} />
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-400">
                  {event.eventType}
                </p>
                <h1 className="font-display text-xl font-semibold text-white truncate">
                  {event.appLabel || event.packageName || 'System Event'}
                </h1>
              </div>
            </div>

            <div className="divide-y divide-slate-800/70">
              {FIELD_CONFIG.map((field) => {
                const { value, isEmpty } = formatValue(event, field);
                if (field.optional && isEmpty) return null;
                return (
                  <div
                    key={field.key}
                    className="grid gap-2 px-6 py-3.5 sm:grid-cols-[180px_1fr] items-start"
                  >
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                      <span className="text-slate-600">{field.icon}</span>
                      <span>{field.label}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      {field.json ? (
                        <pre className="w-full overflow-x-auto rounded-lg border border-slate-800 bg-[#090d14] p-3 font-mono text-[11px] text-cyan-200">
                          {value}
                        </pre>
                      ) : (
                        <span
                          className={`break-all text-xs ${
                            field.monospace ? 'font-mono text-slate-200' : 'text-slate-200'
                          }`}
                        >
                          {value}
                        </span>
                      )}
                      {field.copyable && !isEmpty && (
                        <button
                          type="button"
                          onClick={() => handleCopy(field.key, value)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-cyan-300"
                          title="Copy value"
                        >
                          {copiedField === field.key ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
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
