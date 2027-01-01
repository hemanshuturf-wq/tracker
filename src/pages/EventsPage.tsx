import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Aperture,
  ArrowUp,
  Camera,
  CheckCircle2,
  Clock3,
  Download,
  Inbox,
  Maximize2,
  RefreshCw,
  Smartphone,
  Wifi,
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import gsap from 'gsap';
import { formatDistanceToNow, format } from 'date-fns';
import { db } from '../firebase';
import type { EventType, TrackerEvent, RemoteImage } from '../types';
import Header from '../components/Header';
import { EventFilters } from '../components/EventFilters';
import EventCard from '../components/EventCard';
import UsagePanel from '../components/UsagePanel';
import { AppRestrictionsPanel } from '../components/AppRestrictionsPanel';
import { AmbientSignalCanvas } from '../components/AmbientSignalCanvas';
import { useAuth } from '../context/AuthContext';
import { useUsageData, getStartOfDayMs, useLocalDayKey } from '../hooks/useUsageData';
import { formatBytes, formatDuration } from '../lib/format';
import { UploadApkModal } from '../components/UploadApkModal';

interface Filters {
  eventTypes: EventType[];
  appLabel: string | null;
  dateRange: 'today' | 'yesterday' | '7d' | '30d' | 'all';
  search: string;
}

interface StatItem {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  iconClass: string;
}

const PAGE_SIZE = 40;
const OLDER_PAGE_SIZE = 100;

const PARTNER_UIDS: Record<string, string> = {
  dicrDfK5OphttPlhKs5rBVUqNnC3: 'dVQspayOWZavC1j8FHqZk4ANX3u2',
  dVQspayOWZavC1j8FHqZk4ANX3u2: 'dicrDfK5OphttPlhKs5rBVUqNnC3',
};

function toMillis(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (value !== null && typeof value === 'object') {
    const timestamp = value as {
      toMillis?: () => number;
      seconds?: number;
    };
    if (typeof timestamp.toMillis === 'function') {
      try {
        const parsed = timestamp.toMillis();
        return Number.isFinite(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    if (typeof timestamp.seconds === 'number') {
      return timestamp.seconds * 1000;
    }
  }
  return null;
}

function formatTimestamp(value: unknown): string {
  const millis = toMillis(value);
  if (millis === null) return 'Unknown date';
  return format(new Date(millis), 'MMM d, yyyy · h:mm a');
}

function downloadImage(img: RemoteImage) {
  const link = document.createElement('a');
  link.href = `data:image/jpeg;base64,${img.imageBase64}`;
  const dateStr = new Date(img.timestamp).toISOString().replace(/[:.]/g, '-');
  link.download = `photo-${img.lensFacing}-${dateStr}.jpg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function dedupeEvents(rows: TrackerEvent[]): TrackerEvent[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export default function EventsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isParth =
    user?.uid === 'dicrDfK5OphttPlhKs5rBVUqNnC3' ||
    user?.email?.toLowerCase() === 'parth@gmail.com';
  const isAmisha =
    user?.uid === 'dVQspayOWZavC1j8FHqZk4ANX3u2' ||
    user?.email?.toLowerCase() === 'amisha@gmail.com';

  const partnerUid = isParth
    ? 'dVQspayOWZavC1j8FHqZk4ANX3u2'
    : isAmisha
    ? 'dicrDfK5OphttPlhKs5rBVUqNnC3'
    : user
    ? PARTNER_UIDS[user.uid] ?? null
    : null;

  const partnerName = isParth ? 'Amisha' : isAmisha ? 'Parth' : 'Partner';
  const partnerEmail = isParth
    ? 'amisha@gmail.com'
    : isAmisha
    ? 'parth@gmail.com'
    : 'partner@example.com';

  const [events, setEvents] = useState<TrackerEvent[]>([]);
  const usage = useUsageData(partnerUid, events);
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [autoLoading, setAutoLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newEventCount, setNewEventCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploadApkOpen, setUploadApkOpen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    'connected' | 'connecting' | 'error'
  >('connecting');

  // STRICT 24-HOUR FILTER: Default is 'today'
  const [filters, setFilters] = useState<Filters>({
    eventTypes: [],
    appLabel: null,
    dateRange: 'today',
    search: '',
  });

  const [remoteImages, setRemoteImages] = useState<RemoteImage[]>([]);
  const [visiblePhotoCount, setVisiblePhotoCount] = useState(6);
  const [remoteLoading, setRemoteLoading] = useState(true);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [requestingCamera, setRequestingCamera] = useState<
    'front' | 'back' | null
  >(null);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState<RemoteImage | null>(null);

  const eventsRef = useRef<TrackerEvent[]>([]);
  const liveRowsRef = useRef<TrackerEvent[]>([]);
  const olderRowsRef = useRef<TrackerEvent[]>([]);
  const lastDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const initialLoadRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const autoLoadStartedRef = useRef(false);
  const loadGenerationRef = useRef(0);
  const hasMoreRef = useRef(true);
  const atTopRef = useRef(true);
  const newEventTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  const applyEvents = useCallback((next: TrackerEvent[]) => {
    eventsRef.current = next;
    setEvents(next);
  }, []);

  const handleFilterChange = useCallback((patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const onScroll = () => {
      atTopRef.current = window.scrollY < 160;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePhoto(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Live listener for events
  useEffect(() => {
    if (newEventTimeoutRef.current !== null) {
      clearTimeout(newEventTimeoutRef.current);
      newEventTimeoutRef.current = null;
    }

    if (!partnerUid) {
      applyEvents([]);
      setLoading(false);
      setInitialLoad(false);
      setConnectionStatus('error');
      setError('Please sign in with an authorized family account.');
      setNewEventCount(0);
      return;
    }

    let active = true;
    initialLoadRef.current = true;
    loadingMoreRef.current = false;
    autoLoadStartedRef.current = false;
    loadGenerationRef.current += 1;
    liveRowsRef.current = [];
    olderRowsRef.current = [];
    lastDocRef.current = null;
    hasMoreRef.current = true;

    applyEvents([]);
    setLoading(true);
    setInitialLoad(true);
    setLoadingMore(false);
    setAutoLoading(false);
    setHasMore(true);
    setConnectionStatus('connecting');
    setError(null);
    setNewEventCount(0);

    const eventsQuery = query(
      collection(db, 'events'),
      where('syncedByUid', '==', partnerUid),
      orderBy('observedAtUtc', 'desc'),
      limit(PAGE_SIZE),
    );

    const unsubscribe = onSnapshot(
      eventsQuery,
      (snapshot) => {
        if (!active) return;

        const rows = snapshot.docs.map(
          (docSnap) =>
            ({
              id: docSnap.id,
              ...docSnap.data(),
            }) as TrackerEvent,
        );

        const previousLiveRows = liveRowsRef.current;
        liveRowsRef.current = rows;

        const liveIds = new Set(rows.map((row) => row.id));
        const droppedRows = previousLiveRows.filter((row) => !liveIds.has(row.id));
        if (droppedRows.length > 0) {
          olderRowsRef.current = dedupeEvents([
            ...olderRowsRef.current,
            ...droppedRows,
          ]);
        }

        if (initialLoadRef.current) {
          initialLoadRef.current = false;
          lastDocRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          hasMoreRef.current = rows.length === PAGE_SIZE;
          setHasMore(hasMoreRef.current);
          applyEvents(rows);
          setLoading(false);
          setInitialLoad(false);
          setConnectionStatus('connected');
          setError(null);
          return;
        }

        const currentIds = new Set(eventsRef.current.map((event) => event.id));
        const added = rows.filter((row) => !currentIds.has(row.id));

        if (added.length > 0) {
          if (atTopRef.current) {
            applyEvents(dedupeEvents([...rows, ...olderRowsRef.current]));
          } else {
            setNewEventCount((count) => count + added.length);
          }
        }

        setLoading(false);
        setConnectionStatus('connected');
        setError(null);
      },
      (err) => {
        if (!active) return;
        console.error('Events stream error:', err);
        setConnectionStatus('error');
        setLoading(false);
        setInitialLoad(false);
        setError(err.message || 'Error streaming family activity.');
      },
    );

    return () => {
      active = false;
      unsubscribe();
      if (newEventTimeoutRef.current !== null) {
        clearTimeout(newEventTimeoutRef.current);
        newEventTimeoutRef.current = null;
      }
    };
  }, [partnerUid, refreshKey, applyEvents]);

  const appendOlderRows = useCallback(
    (rows: TrackerEvent[]) => {
      if (rows.length === 0) return;
      olderRowsRef.current = dedupeEvents([...olderRowsRef.current, ...rows]);
      applyEvents(dedupeEvents([...eventsRef.current, ...rows]));
    },
    [applyEvents],
  );

  const fetchOlderPage = useCallback(async (generation: number) => {
    if (generation !== loadGenerationRef.current) return null;
    if (!partnerUid || !lastDocRef.current) return null;

    const olderQuery = query(
      collection(db, 'events'),
      where('syncedByUid', '==', partnerUid),
      orderBy('observedAtUtc', 'desc'),
      startAfter(lastDocRef.current),
      limit(OLDER_PAGE_SIZE),
    );
    const snapshot = await getDocs(olderQuery);
    if (generation !== loadGenerationRef.current) return null;
    const rows = snapshot.docs.map(
      (docSnap) =>
        ({
          id: docSnap.id,
          ...docSnap.data(),
        }) as TrackerEvent,
    );

    if (snapshot.docs.length > 0) {
      lastDocRef.current = snapshot.docs[snapshot.docs.length - 1];
    }

    return {
      rows,
      more: snapshot.docs.length === OLDER_PAGE_SIZE,
    };
  }, [partnerUid]);

  const loadMore = useCallback(async () => {
    if (
      !partnerUid ||
      loadingMoreRef.current ||
      !hasMoreRef.current ||
      !lastDocRef.current
    ) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(true);
    const generation = loadGenerationRef.current;

    try {
      const page = await fetchOlderPage(generation);
      if (!page || generation !== loadGenerationRef.current) return;
      appendOlderRows(page.rows);
      hasMoreRef.current = page.more;
      setHasMore(page.more);
      setError(null);
    } catch (err) {
      console.error('Load more failed:', err);
      setError(
        err instanceof Error ? err.message : 'Could not load older activity.',
      );
    } finally {
      if (generation === loadGenerationRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [partnerUid, fetchOlderPage, appendOlderRows]);

  const loadAllRemaining = useCallback(async () => {
    if (
      !partnerUid ||
      loadingMoreRef.current ||
      !hasMoreRef.current ||
      !lastDocRef.current
    ) {
      return;
    }

    autoLoadStartedRef.current = true;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setAutoLoading(true);
    const generation = loadGenerationRef.current;
    const startOfToday = getStartOfDayMs(new Date());

    try {
      while (hasMoreRef.current && generation === loadGenerationRef.current) {
        const page = await fetchOlderPage(generation);
        if (!page || generation !== loadGenerationRef.current) break;
        appendOlderRows(page.rows);
        hasMoreRef.current = page.more;
        setHasMore(page.more);
        if (!page.more) break;

        // If user is on 'today' filter and oldest fetched event is older than midnight, we can stop!
        if (filters.dateRange === 'today') {
          const oldestTime = page.rows.length > 0
            ? toMillis(page.rows[page.rows.length - 1].observedAtUtc) ?? 0
            : 0;
          if (oldestTime > 0 && oldestTime < startOfToday) {
            break;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (generation === loadGenerationRef.current) {
        setError(null);
      }
    } catch (err) {
      console.error('Load all activity failed:', err);
      setError(
        err instanceof Error ? err.message : 'Could not load all activity.',
      );
    } finally {
      if (generation === loadGenerationRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setAutoLoading(false);
      }
    }
  }, [partnerUid, fetchOlderPage, appendOlderRows, filters.dateRange]);

  // Stream remote camera photos
  useEffect(() => {
    if (!partnerUid) {
      setRemoteImages([]);
      setRemoteLoading(false);
      return;
    }

    setRemoteLoading(true);
    const imagesQuery = query(
      collection(db, 'remote_images'),
      where('deviceId', '==', partnerUid),
      orderBy('timestamp', 'desc'),
      limit(50),
    );

    const unsubscribe = onSnapshot(
      imagesQuery,
      (snapshot) => {
        const rows = snapshot.docs.map(
          (docSnap) =>
            ({
              id: docSnap.id,
              ...docSnap.data(),
            }) as RemoteImage,
        );
        setRemoteImages(rows);
        setRemoteLoading(false);
        setRemoteError(null);
      },
      (err) => {
        console.error('Images error:', err);
        setRemoteLoading(false);
        setRemoteError('Could not load captured photos.');
      },
    );

    return () => unsubscribe();
  }, [partnerUid]);

  const triggerRemoteCamera = useCallback(
    async (lensFacing: 'front' | 'back') => {
      if (!partnerUid || !user?.uid) return;
      setRequestingCamera(lensFacing);
      setCameraMessage(null);
      setCameraError(null);

      try {
        const cmdRef = doc(collection(db, 'remote_commands'));
        await setDoc(cmdRef, {
          command: 'request_capture_photo',
          lensFacing,
          requestedBy: user.uid,
          requestedAt: serverTimestamp(),
          status: 'pending',
          deviceUid: partnerUid,
          requiresOwnerApproval: true,
        });

        setCameraMessage(
          `Request sent. ${partnerName}'s phone will take the ${lensFacing === 'front' ? 'selfie' : 'rear'} photo and upload it here.`,
        );
      } catch (err: any) {
        setCameraError(err.message || 'Failed to dispatch capture command.');
      } finally {
        setRequestingCamera(null);
      }
    },
    [partnerUid, user?.uid, partnerName],
  );

  const localDayKey = useLocalDayKey();

  // STRICT 24-HOUR DATE CUTOFF & FILTERING
  const startOfToday = useMemo(() => {
    void localDayKey;
    void refreshKey;
    return getStartOfDayMs(new Date());
  }, [localDayKey, refreshKey]);
  const startOfYesterday = useMemo(() => startOfToday - 86400000, [startOfToday]);

  const filteredEvents = useMemo(() => {
    const { eventTypes, appLabel, dateRange, search } = filters;
    const searchTrimmed = search.trim().toLowerCase();
    const now = Date.now();

    return events.filter((event) => {
      if (eventTypes.length > 0 && !eventTypes.includes(event.eventType)) {
        return false;
      }
      if (appLabel && event.appLabel !== appLabel) {
        return false;
      }

      const timestamp = toMillis(event.observedAtUtc);

      // STRICT 24-HOUR TIME RULES:
      if (dateRange === 'today') {
        // STRICT RULE: Never display anything before 12:00 AM today!
        if (timestamp === null || timestamp < startOfToday) return false;
      } else if (dateRange === 'yesterday') {
        // STRICT RULE: Yesterday is from yesterday 00:00:00 to 23:59:59
        if (timestamp === null || timestamp < startOfYesterday || timestamp >= startOfToday) return false;
      } else if (dateRange === '7d') {
        if (timestamp === null || timestamp < now - 7 * 86400000) return false;
      } else if (dateRange === '30d') {
        if (timestamp === null || timestamp < now - 30 * 86400000) return false;
      }

      if (searchTrimmed) {
        const haystack =
          `${event.title || ''} ${event.body || ''} ${event.appLabel || ''} ${event.packageName || ''}`.toLowerCase();
        if (!haystack.includes(searchTrimmed)) return false;
      }
      return true;
    });
  }, [events, filters, startOfToday, startOfYesterday]);

  const isViewingYesterday = filters.dateRange === 'yesterday';
  const activeUsageDoc = isViewingYesterday ? usage.yesterday : usage.today;

  const stats: StatItem[] = useMemo(() => {
    const totalData =
      (activeUsageDoc?.totalRxBytes ?? 0) + (activeUsageDoc?.totalTxBytes ?? 0);
    const appCount = (activeUsageDoc?.apps ?? []).filter(
      (a) => a.seconds > 0 || (a.openCount || 0) > 0,
    ).length;
    const labelPrefix = isViewingYesterday ? 'Yesterday' : 'Today';

    return [
      {
        label: `Screen time`,
        value: usage.loading && !activeUsageDoc
          ? '—'
          : formatDuration(activeUsageDoc?.totalSeconds ?? 0),
        detail: `${appCount} app${appCount === 1 ? '' : 's'} · ${labelPrefix}`,
        icon: <Clock3 className="h-3.5 w-3.5 text-zinc-500" />,
        iconClass: '',
      },
      {
        label: `Data usage`,
        value: usage.loading && !activeUsageDoc
          ? '—'
          : formatBytes(totalData),
        detail: 'Wi-Fi + cellular',
        icon: <Wifi className="h-3.5 w-3.5 text-zinc-500" />,
        iconClass: '',
      },
      {
        label: 'Active apps',
        value: String(appCount),
        detail: isViewingYesterday ? 'Yesterday' : 'Since 12:00 AM',
        icon: <Smartphone className="h-3.5 w-3.5 text-zinc-500" />,
        iconClass: '',
      },
      {
        label: 'Events',
        value: String(
          isViewingYesterday
            ? filteredEvents.length
            : (usage.todayEventCount > 0 ? usage.todayEventCount : filteredEvents.length)
        ),
        detail: isViewingYesterday ? 'Yesterday' : 'Today',
        icon: <Activity className="h-3.5 w-3.5 text-zinc-500" />,
        iconClass: '',
      },
    ];
  }, [usage.loading, activeUsageDoc, isViewingYesterday, filteredEvents.length, usage.todayEventCount]);

  const displayedImages = useMemo(
    () => remoteImages.slice(0, visiblePhotoCount),
    [remoteImages, visiblePhotoCount],
  );
  const hasMorePhotos = remoteImages.length > visiblePhotoCount;

  const scrollGallery = (direction: 'left' | 'right') => {
    if (galleryRef.current) {
      galleryRef.current.scrollBy({
        left: direction === 'left' ? -260 : 260,
        behavior: 'smooth',
      });
    }
  };

  const handleCardClick = useCallback(
    (id: string) => {
      navigate(`/event/${id}`);
    },
    [navigate],
  );

  const handleRefresh = useCallback(() => {
    setRefreshKey((key) => key + 1);
    usage.refresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [usage]);

  const showNewEvents = () => {
    applyEvents(dedupeEvents([...liveRowsRef.current, ...olderRowsRef.current]));
    setNewEventCount(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.dash-stagger', {
        y: 8,
        opacity: 0,
        duration: 0.38,
        stagger: 0.04,
        ease: 'power2.out',
        clearProps: 'transform',
      });
    });
    return () => ctx.revert();
  }, []);

  return (
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100 w-full overflow-x-hidden">
      <AmbientSignalCanvas
        variant="dashboard"
        className="pointer-events-none fixed inset-0 h-full w-full opacity-40"
      />

      <Header
        partnerName={partnerName}
        connectionStatus={connectionStatus}
        onOpenUploadApk={() => setUploadApkOpen(true)}
      />

      {newEventCount > 0 && (
        <div className="fixed left-1/2 top-[68px] z-40 -translate-x-1/2 px-4">
          <button
            onClick={showNewEvents}
            className="animate-panel-in flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-100 shadow-lg hover:bg-zinc-800"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span>
              {newEventCount} new event{newEventCount > 1 ? 's' : ''}
            </span>
          </button>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-16 pt-[80px] sm:px-6 overflow-x-hidden">
        {/* OVERVIEW */}
        <section id="overview">
          <div className="dash-stagger flex flex-col gap-4 border-b border-zinc-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl text-white">
                {partnerName}
              </h1>
              <p className="mt-1 text-xs text-zinc-500">
                {partnerEmail}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-md border border-zinc-800 bg-[#0c0c0e] p-0.5">
                {[
                  { id: 'today' as const, label: 'Today' },
                  { id: 'yesterday' as const, label: 'Yesterday' },
                  { id: 'all' as const, label: 'All' },
                ].map((tab) => {
                  const active = filters.dateRange === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleFilterChange({ dateRange: tab.id })}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <button onClick={handleRefresh} className="btn-secondary py-1.5 px-3 text-xs">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* STATS STRIP — single crisp architectural bordered bar */}
          <div className="dash-stagger mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800 lg:grid-cols-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="bg-[#111113] p-4 sm:p-5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-zinc-500 truncate">{stat.label}</p>
                  {stat.icon}
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-semibold leading-none tracking-tight text-white truncate tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-[11px] text-zinc-600 truncate">
                  {stat.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* USAGE & APP LOCKS */}
        <div id="usage" className="mt-10 scroll-mt-24 w-full max-w-full min-w-0">
          <div className="mb-3">
            <h2 className="text-lg font-semibold tracking-tight text-white">Usage</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {isViewingYesterday
                ? 'Full 24-hour record from yesterday.'
                : 'Daily totals starting from 12:00 AM local time.'}
            </p>
          </div>
          <UsagePanel
            today={activeUsageDoc}
            history={usage.history}
            loading={usage.loading}
            error={usage.error}
            onRefresh={usage.refresh}
          />
          <AppRestrictionsPanel
            targetUid={partnerUid}
            partnerName={partnerName}
            knownApps={activeUsageDoc?.apps ?? usage.today?.apps ?? []}
          />
        </div>

        {/* REMOTE CAMERA */}
        <section id="camera" className="mt-10 scroll-mt-24 w-full max-w-full min-w-0">
          <div className="mb-3">
            <h2 className="text-lg font-semibold tracking-tight text-white">Remote camera</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Request front or rear captures from {partnerName}&apos;s device.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[0.8fr_1.6fr] w-full max-w-full min-w-0">
            <div className="surface-card flex flex-col p-5 w-full max-w-full min-w-0">
              <p className="text-sm font-medium text-zinc-100">Capture</p>
              <p className="mt-0.5 text-xs text-zinc-500">Runs via remote command queue</p>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void triggerRemoteCamera('front')}
                  disabled={requestingCamera !== null || !partnerUid}
                  className="btn-primary w-full py-2 text-xs"
                >
                  <Aperture className="h-3.5 w-3.5 shrink-0" />
                  <span>Front camera</span>
                  {requestingCamera === 'front' && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void triggerRemoteCamera('back')}
                  disabled={requestingCamera !== null || !partnerUid}
                  className="btn-secondary w-full py-2 text-xs"
                >
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                  <span>Rear camera</span>
                  {requestingCamera === 'back' && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  )}
                </button>
              </div>

              {cameraMessage && (
                <div className="mt-3 flex items-start gap-2 text-xs text-zinc-300">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{cameraMessage}</span>
                </div>
              )}
              {cameraError && (
                <div className="mt-3 flex items-start gap-2 text-xs text-red-400">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}
            </div>

            <div className="surface-card p-5 w-full max-w-full min-w-0 overflow-hidden">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-medium text-zinc-100">Captures</h3>
                  <span className="font-mono text-xs text-zinc-500">
                    {displayedImages.length} / {remoteImages.length}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {remoteLoading && (
                    <RefreshCw className="mr-1 h-3 w-3 animate-spin text-zinc-400" />
                  )}
                  {remoteImages.length > 0 && (
                    <>
                      <button
                        onClick={() => scrollGallery('left')}
                        className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                        aria-label="Previous photo"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => scrollGallery('right')}
                        className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                        aria-label="Next photo"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {remoteError ? (
                <p className="text-xs text-red-400">{remoteError}</p>
              ) : remoteImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 py-12 text-center">
                  <Camera className="mb-2 h-5 w-5 text-zinc-700" />
                  <p className="text-xs text-zinc-400">No captures yet</p>
                </div>
              ) : (
                <div
                  ref={galleryRef}
                  className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2"
                  style={{ scrollbarWidth: 'thin' }}
                >
                  {displayedImages.map((img) => (
                    <div
                      key={img.id}
                      className="group relative w-36 sm:w-44 shrink-0 snap-start overflow-hidden rounded-lg border border-zinc-800 bg-[#0c0c0e]"
                    >
                      <div className="relative aspect-square overflow-hidden bg-zinc-900">
                        <img
                          src={`data:image/jpeg;base64,${img.imageBase64}`}
                          alt="Remote capture"
                          className="h-full w-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => setActivePhoto(img)}
                            className="rounded-md bg-zinc-900/95 p-2 text-zinc-100 hover:bg-zinc-800"
                            title="Inspect"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadImage(img);
                            }}
                            className="rounded-md bg-zinc-900/95 p-2 text-zinc-100 hover:bg-zinc-800"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] text-zinc-500 border-t border-zinc-800/80">
                        <span className="capitalize">{img.lensFacing}</span>
                        <span className="font-mono truncate">
                          {formatDistanceToNow(new Date(img.timestamp), { addSuffix: true })}
                        </span>
                      </div>
                    </div>
                  ))}

                  {hasMorePhotos && (
                    <button
                      onClick={() =>
                        setVisiblePhotoCount((prev) =>
                          Math.min(prev + 6, remoteImages.length),
                        )
                      }
                      className="flex w-36 shrink-0 snap-start flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-800 p-3 text-center text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Load more</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ACTIVITY TIMELINE */}
        <section id="activity" className="mt-10 scroll-mt-24">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-white">
                Activity
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {isViewingYesterday
                  ? 'Events from yesterday.'
                  : 'Chronological stream from 12:00 AM today.'}
              </p>
            </div>
            <span className="font-mono text-xs text-zinc-500">
              {filteredEvents.length} events
            </span>
          </div>

          <EventFilters
            filters={filters}
            onChange={handleFilterChange}
            events={events}
          />

          {loading && initialLoad ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-[68px] rounded-lg" />
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="surface-card flex flex-col items-center justify-center px-6 py-12 text-center">
              <Inbox className="mb-2 h-5 w-5 text-zinc-600" />
              <p className="text-xs font-medium text-zinc-300">
                {isViewingYesterday ? 'No activity yesterday' : 'No matching events'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {isViewingYesterday
                  ? 'Switch to All to browse older records.'
                  : 'New events appear as the device is used.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredEvents.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  onClick={() => handleCardClick(event.id)}
                />
              ))}
            </div>
          )}

          <div ref={loadMoreRef} className="mt-6 flex justify-center py-3">
            {autoLoading || loadingMore ? (
              <span className="inline-flex items-center gap-2 text-xs text-zinc-500">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Loading…
              </span>
            ) : hasMore ? (
              <div className="flex items-center gap-2">
                <button onClick={() => void loadMore()} className="btn-secondary text-xs">
                  Load next 100
                </button>
                <button onClick={() => void loadAllRemaining()} className="btn-primary text-xs">
                  Load all
                </button>
              </div>
            ) : (
              <span className="text-xs text-zinc-600">End of log</span>
            )}
          </div>
        </section>
      </main>

      {/* FULLSCREEN PHOTO MODAL */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setActivePhoto(null)}
        >
          <div
            className="animate-panel-in relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111113] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-medium capitalize text-zinc-200">
                  {activePhoto.lensFacing} camera
                </span>
                <span className="text-zinc-600">·</span>
                <span className="font-mono text-zinc-400">
                  {formatTimestamp(activePhoto.timestamp)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadImage(activePhoto)}
                  className="btn-primary py-1.5 px-3 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-hidden bg-black p-3">
              <img
                src={`data:image/jpeg;base64,${activePhoto.imageBase64}`}
                alt="Captured photo"
                className="max-h-[65vh] w-auto max-w-full rounded-md object-contain"
                decoding="async"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-zinc-800 px-4 py-2 font-mono text-[10px] text-zinc-500">
              <span className="truncate">{activePhoto.deviceId}</span>
              <span>
                {formatDistanceToNow(new Date(activePhoto.timestamp), { addSuffix: true })}
              </span>
            </div>
          </div>
        </div>
      )}

      {uploadApkOpen && (
        <UploadApkModal onClose={() => setUploadApkOpen(false)} />
      )}
    </div>
  );
}
