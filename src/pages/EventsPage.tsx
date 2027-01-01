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
import { formatDistanceToNow, format, subDays } from 'date-fns';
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
        label: `Screen time ${labelPrefix.toLowerCase()}`,
        value: usage.loading && !activeUsageDoc
          ? '—'
          : formatDuration(activeUsageDoc?.totalSeconds ?? 0),
        detail: `${appCount} app${appCount === 1 ? '' : 's'} tracked`,
        icon: <Clock3 className="h-4 w-4" />,
        iconClass: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
      },
      {
        label: `Data ${labelPrefix.toLowerCase()}`,
        value: usage.loading && !activeUsageDoc
          ? '—'
          : formatBytes(totalData),
        detail: 'Wi-Fi + cellular',
        icon: <Wifi className="h-4 w-4" />,
        iconClass: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
      },
      {
        label: 'Apps active',
        value: String(appCount),
        detail: isViewingYesterday ? 'Used yesterday' : 'Since 00:00 local',
        icon: <Smartphone className="h-4 w-4" />,
        iconClass: 'bg-sky-500/10 text-sky-400 border border-sky-500/20',
      },
      {
        label: isViewingYesterday ? 'Events yesterday' : 'Events today',
        value: String(
          isViewingYesterday
            ? filteredEvents.length
            : (usage.todayEventCount > 0 ? usage.todayEventCount : filteredEvents.length)
        ),
        detail: isViewingYesterday
          ? 'Full 24h record'
          : 'Live event stream',
        icon: <Activity className="h-4 w-4" />,
        iconClass: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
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
        y: 16,
        opacity: 0,
        duration: 0.5,
        stagger: 0.055,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    });
    return () => ctx.revert();
  }, []);

  return (
    <div className="relative min-h-screen bg-[#07090d] text-slate-100 w-full overflow-x-hidden bg-grid-pattern">
      <AmbientSignalCanvas
        variant="dashboard"
        className="pointer-events-none fixed inset-0 h-full w-full opacity-55"
      />

      <Header
        partnerName={partnerName}
        connectionStatus={connectionStatus}
        onOpenUploadApk={() => setUploadApkOpen(true)}
      />

      {newEventCount > 0 && (
        <div className="fixed left-1/2 top-[76px] z-40 -translate-x-1/2 px-4 max-w-[calc(100vw-2rem)]">
          <button
            onClick={showNewEvents}
            className="flex animate-slide-down-fade items-center gap-2 rounded-full border border-cyan-400/50 bg-[#0b1520]/95 px-4 py-2 font-mono text-xs font-medium text-cyan-300 shadow-[0_0_24px_-4px_rgba(34,211,238,0.5)] backdrop-blur transition-transform hover:-translate-y-0.5"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span>
              {newEventCount} new event{newEventCount > 1 ? 's' : ''}
            </span>
          </button>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-16 pt-[82px] sm:px-6 sm:pt-[90px] lg:px-8 overflow-x-hidden">
        {/* OVERVIEW SECTION */}
        <section id="overview">
          <div className="dash-stagger flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">
                  Telemetry Console
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Synced
                </span>
              </div>
              <h1 className="font-display mt-1.5 text-3xl font-semibold tracking-tight sm:text-4xl text-white">
                {partnerName}&apos;s Device
              </h1>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-400">
                Real-time usage metrics, dynamic app restrictions, remote captures, and event logs.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0d1119] px-3 py-1.5 font-mono text-[11px] text-slate-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                {partnerEmail}
              </span>
              <button onClick={handleRefresh} className="btn-secondary font-mono text-[11px] uppercase tracking-wider">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 font-mono text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* DAY SELECTOR */}
          <div className="dash-stagger mt-4 flex flex-wrap sm:flex-nowrap items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: 'today' as const, label: 'Today', meta: format(new Date(), 'MMM d') },
              { id: 'yesterday' as const, label: 'Yesterday', meta: format(subDays(new Date(), 1), 'MMM d') },
              { id: 'all' as const, label: 'All Activity', meta: null },
            ].map((tab) => {
              const active = filters.dateRange === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleFilterChange({ dateRange: tab.id })}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider shrink-0 transition-all ${
                    active
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 shadow-[0_0_20px_-8px_rgba(34,211,238,0.5)]'
                      : 'border-slate-800 bg-[#0d1119] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.meta && <span className="text-[10px] opacity-70">{tab.meta}</span>}
                </button>
              );
            })}
          </div>

          {/* STATS TILES */}
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 w-full max-w-full min-w-0">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="dash-stagger surface-card surface-card-hover p-4 min-w-0"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 truncate">
                    {stat.label}
                  </p>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${stat.iconClass}`}
                  >
                    {stat.icon}
                  </span>
                </div>
                <p className="font-display mt-2.5 text-2xl sm:text-3xl font-semibold leading-none tracking-tight text-white truncate tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-2 font-mono text-[10px] text-slate-500 truncate">
                  {stat.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* USAGE & APP LOCKS SECTION */}
        <div id="usage" className="mt-8 scroll-mt-24 w-full max-w-full min-w-0">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">
                Telemetry
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                Usage &amp; Bandwidth
              </h2>
              <p className="text-xs text-slate-400">
                {isViewingYesterday
                  ? 'Full 24-hour usage and data breakdown from yesterday.'
                  : 'Strictly scoped from 00:00 local time today.'}
              </p>
            </div>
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

        {/* REMOTE CAMERA SECTION */}
        <section id="camera" className="mt-8 scroll-mt-24 w-full max-w-full min-w-0">
          <div className="mb-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">
              Capture
            </p>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Remote Camera
            </h2>
            <p className="text-xs text-slate-400">
              Trigger front or rear captures from {partnerName}&apos;s device and inspect recent snapshots.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[0.85fr_1.55fr] w-full max-w-full min-w-0">
            <div className="surface-card flex flex-col p-5 w-full max-w-full min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/25 bg-cyan-500/10 text-cyan-400 shrink-0">
                  <Camera className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white truncate">Capture Command</h3>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 truncate">
                    Front / Rear lens
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2 w-full min-w-0">
                <button
                  type="button"
                  onClick={() => void triggerRemoteCamera('front')}
                  disabled={requestingCamera !== null || !partnerUid}
                  className="btn-primary w-full py-2.5 text-xs"
                >
                  <Aperture className="h-4 w-4 shrink-0" />
                  <span>Capture Front Camera</span>
                  {requestingCamera === 'front' && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void triggerRemoteCamera('back')}
                  disabled={requestingCamera !== null || !partnerUid}
                  className="btn-secondary w-full py-2.5 text-xs"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>Capture Rear Camera</span>
                  {requestingCamera === 'back' && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  )}
                </button>
              </div>

              <p className="mt-4 font-mono text-[10px] leading-relaxed text-slate-500">
                Executes via remote command queue. Captures sync directly into the gallery.
              </p>

              {cameraMessage && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{cameraMessage}</span>
                </div>
              )}
              {cameraError && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-[11px] text-red-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}
            </div>

            {/* GALLERY */}
            <div className="surface-card p-5 w-full max-w-full min-w-0 overflow-hidden">
              <div className="mb-3 flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Aperture className="h-4 w-4 text-cyan-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-white truncate">Captures</h3>
                  <span className="font-mono text-[10px] text-slate-500 shrink-0">
                    {displayedImages.length} / {remoteImages.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {remoteLoading && (
                    <RefreshCw className="mr-1 h-3 w-3 animate-spin text-cyan-400" />
                  )}
                  {remoteImages.length > 0 && (
                    <>
                      <button
                        onClick={() => scrollGallery('left')}
                        className="rounded-lg border border-slate-800 bg-[#0a0e15] p-1 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                        aria-label="Previous photo"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => scrollGallery('right')}
                        className="rounded-lg border border-slate-800 bg-[#0a0e15] p-1 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                        aria-label="Next photo"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {remoteError ? (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">
                  {remoteError}
                </p>
              ) : remoteImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#090d14] py-12 text-center">
                  <Camera className="mb-2 h-6 w-6 text-slate-600" />
                  <p className="text-xs font-medium text-slate-400">No captures yet</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    Trigger a capture command to populate the feed.
                  </p>
                </div>
              ) : (
                <div
                  ref={galleryRef}
                  className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2 pt-1 w-full max-w-full min-w-0"
                  style={{ scrollbarWidth: 'thin' }}
                >
                  {displayedImages.map((img) => (
                    <div
                      key={img.id}
                      className="group relative w-36 sm:w-44 shrink-0 snap-start overflow-hidden rounded-xl border border-slate-800 bg-[#090d14] transition-all hover:border-cyan-500/40"
                    >
                      <div className="relative aspect-square overflow-hidden bg-slate-900">
                        <img
                          src={`data:image/jpeg;base64,${img.imageBase64}`}
                          alt="Remote capture"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                          decoding="async"
                        />
                        <span className="absolute left-2 top-2 rounded border border-slate-700/80 bg-[#07090d]/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-cyan-300 backdrop-blur">
                          {img.lensFacing === 'front' ? 'Front' : 'Rear'}
                        </span>

                        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => setActivePhoto(img)}
                            className="rounded-lg border border-slate-600 bg-[#0d1119]/95 p-2 text-cyan-300 hover:border-cyan-400"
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
                            className="rounded-lg border border-slate-600 bg-[#0d1119]/95 p-2 text-slate-200 hover:border-cyan-400 hover:text-cyan-300"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="px-2.5 py-2 border-t border-slate-800/80">
                        <p className="font-mono text-[10px] text-slate-400 truncate">
                          {formatDistanceToNow(new Date(img.timestamp), {
                            addSuffix: true,
                          })}
                        </p>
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
                      className="flex w-36 shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-[#090d14] p-3 text-center transition-colors hover:border-cyan-500/40"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                        <Plus className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
                        Load more
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ACTIVITY TIMELINE SECTION */}
        <section id="activity" className="mt-8 scroll-mt-24">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">
                Audit Log
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                {isViewingYesterday ? 'Yesterday Activity' : 'Activity Timeline'}
              </h2>
              <p className="text-xs text-slate-400">
                {isViewingYesterday
                  ? 'Recorded strictly across yesterday (24h window).'
                  : 'Chronological stream starting from 00:00 local time.'}
              </p>
            </div>
            <span className="rounded-lg border border-slate-800 bg-[#0d1119] px-2.5 py-1 font-mono text-[10px] font-medium text-cyan-300">
              {filteredEvents.length} events
            </span>
          </div>

          <EventFilters
            filters={filters}
            onChange={handleFilterChange}
            events={events}
          />

          {loading && initialLoad ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-[72px] rounded-xl" />
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="surface-card flex flex-col items-center justify-center px-6 py-12 text-center">
              <Inbox className="mb-2 h-6 w-6 text-slate-600" />
              <p className="text-sm font-medium text-slate-200">
                {isViewingYesterday
                  ? 'No activity recorded yesterday'
                  : 'No matching events today'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {isViewingYesterday
                  ? 'Switch to "All Activity" to browse older records.'
                  : 'New events stream in real time as the device is used.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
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
              <span className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0d1119] px-3 py-1.5 font-mono text-[11px] text-slate-400">
                <RefreshCw className="h-3 w-3 animate-spin text-cyan-400" />
                Loading events…
              </span>
            ) : hasMore ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void loadMore()}
                  className="btn-secondary font-mono text-[11px] uppercase tracking-wider"
                >
                  Load next 100
                </button>
                <button
                  onClick={() => void loadAllRemaining()}
                  className="btn-primary font-mono text-[11px] uppercase tracking-wider"
                >
                  Load all
                </button>
              </div>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate-600">
                End of log
              </span>
            )}
          </div>
        </section>
      </main>

      {/* FULLSCREEN PHOTO MODAL */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4"
          onClick={() => setActivePhoto(null)}
        >
          <div
            className="animate-modal-enter relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1119] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 bg-[#0a0e15]">
              <div className="flex items-center gap-2.5">
                <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  {activePhoto.lensFacing === 'front' ? 'Front' : 'Rear'}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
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
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-white"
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
                className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain"
                decoding="async"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-800 px-4 py-2 font-mono text-[10px] text-slate-500 bg-[#0a0e15]">
              <span className="truncate">DEVICE: {activePhoto.deviceId}</span>
              <span>
                {formatDistanceToNow(new Date(activePhoto.timestamp), {
                  addSuffix: true,
                })}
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
