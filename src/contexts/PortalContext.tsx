import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  ALL_CATEGORIES,
  ALL_QUALIFICATIONS,
  ALL_SECTIONS,
  AdminReport,
  ApplicationStage,
  ExamCategory,
  LanguageCode,
  LiveNotification,
  PostSection,
  PostStatus,
  PushDeliveryMode,
  PushPermissionState,
  PushSubscriptionRecord,
  QualificationLevel,
  ReminderStatus,
  ReportType,
  SarkariPost,
  SavedJob,
  ScheduledExamReminder,
  StudyActivityType,
  StudyLog,
  ThemePreference,
  UserProfile,
  VALID_DATE_REGEX,
  clampInt,
  clampString,
  sanitizeHttpsUrl,
  sanitizeId,
} from '../types/portal';
import { SEED_NOTIFICATIONS, SEED_POSTS } from '../data/seedCatalog';
import { TRANSLATIONS, TranslationDict } from '../i18n/translations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { resolveOfficialUrl } from '../utils/officialLinks';
import {
  getFriendlyDeviceLabel,
  getNotificationPermissionSafe,
  getOrCreatePushDeviceId,
  listenToForegroundMessages,
  showInstantBrowserNotification,
  subscribeToFirebasePush,
  unsubscribeFromFirebasePush,
} from '../utils/firebaseMessaging';
import {
  DEFAULT_EXAM_TIME,
  DEFAULT_LEAD_HOURS,
  MAX_SCHEDULED_MS,
  buildExamReminderPushPayload,
  buildReminderDocId,
  computeScheduledTriggerMs,
  isReminderDueNow,
  resolveExamDateForSavedJob,
  sanitizeExamTime,
} from '../utils/examReminderScheduler';

const LS_SAVED_JOBS = 'sarkari_live_saved_jobs_v1';
const LS_STUDY_LOGS = 'sarkari_live_study_logs_v1';
const LS_READ_NOTIFS = 'sarkari_live_read_notifs_v1';
const LS_LANG = 'sarkari_live_lang_v1';
const LS_THEME = 'sarkari_live_theme_v1';
const LS_CACHED_POSTS = 'sarkari_live_cached_posts_v3';
const LS_PUSH_SUB = 'indian_stats_push_sub_v1';
const LS_SCHEDULED_REMINDERS = 'indian_stats_scheduled_reminders_v1';

const DEFAULT_PUSH_SECTIONS: PostSection[] = ['latest_job', 'result', 'admit_card', 'answer_key'];

function notifTypeToSection(type: LiveNotification['type']): PostSection {
  switch (type) {
    case 'result':
      return 'result';
    case 'admit_card':
      return 'admit_card';
    case 'answer_key':
      return 'answer_key';
    case 'job':
    case 'deadline':
    default:
      return 'latest_job';
  }
}

function tsToMs(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function clampMinMax(raw: unknown, minLen: number, maxLen: number, fallback: string): string {
  const cleaned = clampString(typeof raw === 'string' ? raw : '', maxLen);
  if (cleaned.length >= minLen) return cleaned;
  return clampString(fallback, maxLen);
}

const VALID_POST_STATUSES: PostStatus[] = ['active', 'closing_soon', 'released', 'archived'];
const MIN_REMINDER_MS = 1700000000000;

function toValidSection(val: unknown): PostSection {
  return ALL_SECTIONS.includes(val as PostSection) ? (val as PostSection) : 'latest_job';
}

function toValidCategory(val: unknown): ExamCategory {
  return ALL_CATEGORIES.includes(val as ExamCategory) ? (val as ExamCategory) : 'SSC';
}

function toValidQualification(val: unknown): QualificationLevel {
  return ALL_QUALIFICATIONS.includes(val as QualificationLevel)
    ? (val as QualificationLevel)
    : 'Graduate';
}

function toValidPostStatus(val: unknown): PostStatus {
  return VALID_POST_STATUSES.includes(val as PostStatus) ? (val as PostStatus) : 'active';
}

export interface NewPostInput {
  title: string;
  titleHi: string;
  titleMr: string;
  organization: string;
  section: PostSection;
  category: ExamCategory;
  state: string;
  qualification: SarkariPost['qualification'];
  vacancies: number;
  ageLimit: string;
  applicationFee: string;
  salaryRange: string;
  payScale?: string;
  payLevel?: string;
  inHandEstimate?: string;
  startDate: string;
  lastDate: string;
  examDate: string;
  admitCardDate: string;
  applyUrl: string;
  admitCardUrl: string;
  notificationUrl: string;
  officialWebsite: string;
  summary: string;
  summaryHi: string;
  isFeatured: boolean;
  status: SarkariPost['status'];
  broadcastAlert: boolean;
}

export interface UpdatePostLinksInput {
  applyUrl: string;
  admitCardUrl: string;
  notificationUrl: string;
  officialWebsite: string;
  lastDate?: string;
  status?: SarkariPost['status'];
  broadcastAlert?: boolean;
}

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'alert';
}

export interface LiveSyncMeta {
  lastSyncedAt: number;
  nextSyncAt: number;
  totalSynced: number;
  hydratedCount: number;
  syncing: boolean;
}

interface LiveSyncApiResponse {
  posts?: SarkariPost[];
  notifications?: LiveNotification[];
  lastSyncedAt?: number;
  nextSyncAt?: number;
  totalSynced?: number;
  hydratedCount?: number;
  syncing?: boolean;
}

interface PortalContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isOnline: boolean;
  userProfile: UserProfile | null;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: TranslationDict;
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
  toggleDarkMode: () => void;
  posts: SarkariPost[];
  firestorePostIds: Set<string>;
  postsLoading: boolean;
  liveSyncMeta: LiveSyncMeta;
  refreshLiveSync: () => Promise<number>;
  hydratePostDetails: (postId: string) => Promise<void>;
  syncLivePostsToFirestore: () => Promise<number>;
  notifications: LiveNotification[];
  readNotifIds: Set<string>;
  unreadCount: number;
  markNotifRead: (id: string) => void;
  markAllNotifsRead: () => void;
  savedJobs: SavedJob[];
  isJobSaved: (postId: string) => boolean;
  toggleSaveJob: (post: SarkariPost) => Promise<void>;
  updateSavedJob: (
    savedJobId: string,
    updates: {
      stage: ApplicationStage;
      preparationProgress: number;
      notes: string;
      reminderDate: string;
    }
  ) => Promise<void>;
  removeSavedJob: (savedJobId: string) => Promise<void>;
  studyLogs: StudyLog[];
  addStudyLog: (entry: {
    date: string;
    category: string;
    studyMinutes: number;
    mockScore: number;
    activityType: StudyActivityType;
    note: string;
  }) => Promise<void>;
  deleteStudyLog: (logId: string) => Promise<void>;
  adminReports: AdminReport[];
  publishPost: (input: NewPostInput) => Promise<void>;
  updatePostLinks: (post: SarkariPost, updates: UpdatePostLinksInput) => Promise<boolean>;
  deletePost: (postId: string) => Promise<void>;
  syncDefaultCatalogToFirestore: () => Promise<number>;
  generateAdminReport: (reportType: ReportType, title: string, notes: string) => Promise<AdminReport>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updateUserPreferences: (prefs: {
    targetCategories?: ExamCategory[];
    preferredState?: string;
    alertsEnabled?: boolean;
  }) => Promise<void>;
  pushDeviceId: string;
  pushSubscription: PushSubscriptionRecord | null;
  deviceSubscriptions: PushSubscriptionRecord[];
  pushPermission: PushPermissionState;
  pushBusy: boolean;
  pushFallbackHint: string | null;
  subscribeToPushAlerts: (options?: {
    categories?: ExamCategory[];
    sections?: PostSection[];
  }) => Promise<boolean>;
  unsubscribeFromPushAlerts: (targetSubscriptionId?: string) => Promise<void>;
  updatePushTopics: (updates: {
    categories?: ExamCategory[];
    sections?: PostSection[];
  }) => Promise<void>;
  sendTestPushAlert: () => Promise<void>;
  scheduledReminders: ScheduledExamReminder[];
  scheduleExamReminder: (input: {
    postId: string;
    examTitle: string;
    organization: string;
    examDateIso: string;
    examTime?: string;
    leadHours?: number;
    ensurePushEnabled?: boolean;
  }) => Promise<ScheduledExamReminder | null>;
  scheduleAllSavedExamReminders: () => Promise<number>;
  updateReminderStatus: (reminderId: string, nextStatus: ReminderStatus) => Promise<void>;
  deleteScheduledReminder: (reminderId: string) => Promise<void>;
  previewScheduledReminderPush: (reminderId: string) => Promise<void>;
  toast: ToastMessage | null;
  dismissToast: () => void;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
  getLocalizedTitle: (post: SarkariPost) => string;
  getLocalizedSummary: (post: SarkariPost) => string;
}

const PortalContext = createContext<PortalContextValue | undefined>(undefined);

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota / private mode restrictions
  }
}

function isTransientOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'cancelled' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const stored = readLS<string>(LS_LANG, 'en');
    return stored === 'hi' || stored === 'mr' ? stored : 'en';
  });

  const [theme, setThemeState] = useState<ThemePreference>(() => {
    const stored = readLS<string>(LS_THEME, 'light');
    return stored === 'dark' || stored === 'light' || stored === 'system' ? stored : 'light';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  const [firestorePosts, setFirestorePosts] = useState<SarkariPost[]>([]);
  const [liveSyncedPosts, setLiveSyncedPosts] = useState<SarkariPost[]>([]);
  const [liveSyncedNotifs, setLiveSyncedNotifs] = useState<LiveNotification[]>([]);
  const [liveSyncMeta, setLiveSyncMeta] = useState<LiveSyncMeta>({
    lastSyncedAt: 0,
    nextSyncAt: 0,
    totalSynced: 0,
    hydratedCount: 0,
    syncing: false,
  });
  const [postsLoading, setPostsLoading] = useState(true);
  const [cachedPostsFallback] = useState<SarkariPost[]>(() =>
    readLS<SarkariPost[]>(LS_CACHED_POSTS, SEED_POSTS)
  );

  const [firestoreNotifs, setFirestoreNotifs] = useState<LiveNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(
    () => new Set(readLS<string[]>(LS_READ_NOTIFS, []))
  );

  const [localSavedJobs, setLocalSavedJobs] = useState<SavedJob[]>(() =>
    readLS<SavedJob[]>(LS_SAVED_JOBS, [])
  );
  const [cloudSavedJobs, setCloudSavedJobs] = useState<SavedJob[]>([]);

  const [localStudyLogs, setLocalStudyLogs] = useState<StudyLog[]>(() =>
    readLS<StudyLog[]>(LS_STUDY_LOGS, [
      {
        id: 'local_log_1',
        userId: 'guest',
        date: '2026-11-28',
        category: 'SSC',
        studyMinutes: 140,
        mockScore: 74,
        activityType: 'mock_test',
        note: 'SSC CGL Tier-I Quantitative Aptitude Full Mock',
        createdAtMs: Date.now() - 4 * 86400000,
      },
      {
        id: 'local_log_2',
        userId: 'guest',
        date: '2026-11-30',
        category: 'Railway',
        studyMinutes: 110,
        mockScore: 81,
        activityType: 'study',
        note: 'RRB NTPC General Awareness & Current Affairs Revision',
        createdAtMs: Date.now() - 2 * 86400000,
      },
      {
        id: 'local_log_3',
        userId: 'guest',
        date: '2026-12-02',
        category: 'Banking',
        studyMinutes: 165,
        mockScore: 85,
        activityType: 'mock_test',
        note: 'SBI Clerk Prelims Reasoning & Speed Drill',
        createdAtMs: Date.now() - 86400000,
      },
    ])
  );
  const [cloudStudyLogs, setCloudStudyLogs] = useState<StudyLog[]>([]);
  const [adminReports, setAdminReports] = useState<AdminReport[]>([]);

  const [pushDeviceId] = useState<string>(() => getOrCreatePushDeviceId());
  const [localPushSub, setLocalPushSub] = useState<PushSubscriptionRecord | null>(() =>
    readLS<PushSubscriptionRecord | null>(LS_PUSH_SUB, null)
  );
  const [cloudPushSubs, setCloudPushSubs] = useState<PushSubscriptionRecord[]>([]);
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    getNotificationPermissionSafe()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFallbackHint, setPushFallbackHint] = useState<string | null>(null);
  const [localScheduledReminders, setLocalScheduledReminders] = useState<ScheduledExamReminder[]>(
    () => readLS<ScheduledExamReminder[]>(LS_SCHEDULED_REMINDERS, [])
  );
  const [cloudScheduledReminders, setCloudScheduledReminders] = useState<ScheduledExamReminder[]>(
    []
  );

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const initialNotifLoadedRef = useRef(false);
  const liveSyncInitializedRef = useRef(false);
  const lastLiveFetchRef = useRef(0);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const activePushSubRef = useRef<PushSubscriptionRecord | null>(null);
  const dispatchedReminderIdsRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastMessage['tone'] = 'info') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: `t_${Date.now()}`,
        title,
        description,
        tone,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return user.email === BOOTSTRAPPED_ADMIN_EMAIL || isAdminDoc;
  }, [user, isAdminDoc]);

  // Apply Dark / Light theme cleanly to <html>
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const compute = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      setResolvedTheme(dark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', dark);
    };
    compute();
    media.addEventListener('change', compute);
    return () => media.removeEventListener('change', compute);
  }, [theme]);

  // Persist local guest data for offline resilience
  useEffect(() => {
    writeLS(LS_LANG, language);
  }, [language]);

  useEffect(() => {
    writeLS(LS_THEME, theme);
  }, [theme]);

  useEffect(() => {
    writeLS(LS_SAVED_JOBS, localSavedJobs);
  }, [localSavedJobs]);

  useEffect(() => {
    writeLS(LS_STUDY_LOGS, localStudyLogs);
  }, [localStudyLogs]);

  useEffect(() => {
    writeLS(LS_READ_NOTIFS, Array.from(readNotifIds));
  }, [readNotifIds]);

  useEffect(() => {
    writeLS(LS_PUSH_SUB, localPushSub);
  }, [localPushSub]);

  useEffect(() => {
    writeLS(LS_SCHEDULED_REMINDERS, localScheduledReminders);
  }, [localScheduledReminders]);

  const reportListenerError = useCallback(
    (error: unknown, operationType: OperationType, path: string, fatal = false) => {
      if (isTransientOfflineError(error)) {
        return;
      }
      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrapped) {
        if (fatal) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    []
  );

  const ensureUserProfileDoc = useCallback(
    async (fbUser: User) => {
      const userDocRef = doc(db, 'users', fbUser.uid);
      const userSnap = await getDoc(userDocRef);
      if (!userSnap.exists()) {
        await setDoc(userDocRef, {
          uid: fbUser.uid,
          displayName: clampMinMax(fbUser.displayName, 1, 100, 'Aspirant'),
          email: clampMinMax(fbUser.email, 3, 160, 'user@example.com'),
          preferredLanguage: language,
          preferredTheme: theme,
          targetCategories: ['SSC', 'UPSC', 'Railway'],
          preferredState: 'All India',
          alertsEnabled: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [language, theme]
  );

  // Firebase Auth Listener & Profile Bootstrap
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setUser(fbUser);
      setAuthReady(true);

      if (!fbUser || !fbUser.emailVerified) {
        setProfileReadyUid(null);
        setIsAdminDoc(false);
        setUserProfile(null);
        setCloudSavedJobs([]);
        setCloudStudyLogs([]);
        setCloudPushSubs([]);
        setCloudScheduledReminders([]);
        setAdminReports([]);
        return;
      }

      // Check trusted /admins/{uid}
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        if (active) setIsAdminDoc(adminSnap.exists());
      } catch {
        if (active) setIsAdminDoc(false);
      }

      // Ensure private /users/{uid} profile exists BEFORE attaching subcollection listeners (Master Gate parent)
      const userRef = doc(db, 'users', fbUser.uid);
      try {
        const profileSnap = await getDoc(userRef);
        if (!profileSnap.exists()) {
          const initialProfile = {
            uid: fbUser.uid,
            displayName: clampMinMax(fbUser.displayName, 1, 100, 'Aspirant'),
            email: clampMinMax(fbUser.email, 3, 160, 'user@example.com'),
            preferredLanguage: language,
            preferredTheme: theme,
            targetCategories: ['SSC', 'UPSC', 'Railway'],
            preferredState: 'All India',
            alertsEnabled: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, initialProfile);
        }
        if (active) setProfileReadyUid(fbUser.uid);
      } catch (error) {
        console.warn('Profile bootstrap deferred:', error);
      }
    });

    return () => {
      active = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time listener: Public /posts
  useEffect(() => {
    const postsQuery = query(collection(db, 'posts'), where('isPublic', '==', true), limit(100));
    const unsub = onSnapshot(
      postsQuery,
      (snap) => {
        const live: SarkariPost[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            title: String(data.title || ''),
            titleHi: String(data.titleHi || data.title || ''),
            titleMr: String(data.titleMr || data.title || ''),
            organization: String(data.organization || ''),
            section: (data.section as PostSection) || 'latest_job',
            category: (data.category as ExamCategory) || 'SSC',
            state: String(data.state || 'All India'),
            qualification: (data.qualification as SarkariPost['qualification']) || 'Graduate',
            vacancies: Number(data.vacancies || 0),
            ageLimit: String(data.ageLimit || ''),
            applicationFee: String(data.applicationFee || ''),
            salaryRange: String(data.salaryRange || ''),
            payScale: data.payScale ? String(data.payScale) : '',
            payLevel: data.payLevel ? String(data.payLevel) : '',
            inHandEstimate: data.inHandEstimate ? String(data.inHandEstimate) : '',
            startDate: String(data.startDate || ''),
            lastDate: String(data.lastDate || ''),
            examDate: String(data.examDate || ''),
            admitCardDate: String(data.admitCardDate || ''),
            applyUrl: String(data.applyUrl || 'https://india.gov.in/'),
            admitCardUrl: String(data.admitCardUrl || ''),
            notificationUrl: String(data.notificationUrl || ''),
            officialWebsite: String(data.officialWebsite || ''),
            summary: String(data.summary || ''),
            summaryHi: String(data.summaryHi || data.summary || ''),
            isNew: Boolean(data.isNew),
            isFeatured: Boolean(data.isFeatured),
            isPublic: Boolean(data.isPublic),
            status: (data.status as SarkariPost['status']) || 'active',
            viewCount: Number(data.viewCount || 0),
            createdBy: String(data.createdBy || ''),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
            source: 'firestore',
          };
        });
        setFirestorePosts(live);
        setPostsLoading(false);
      },
      (error) => {
        setPostsLoading(false);
        reportListenerError(error, OperationType.LIST, 'posts');
      }
    );

    return () => unsub();
  }, [reportListenerError]);

  // Real-time listener: Public /notifications (triggers instant toast & optional browser notification!)
  useEffect(() => {
    const notifsQuery = query(
      collection(db, 'notifications'),
      where('isPublic', '==', true),
      limit(50)
    );
    const unsub = onSnapshot(
      notifsQuery,
      (snap) => {
        const list: LiveNotification[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            postId: String(data.postId || ''),
            title: String(data.title || ''),
            titleHi: String(data.titleHi || data.title || ''),
            message: String(data.message || ''),
            messageHi: String(data.messageHi || data.message || ''),
            type: (data.type as LiveNotification['type']) || 'job',
            priority: data.priority === 'high' ? 'high' : 'normal',
            isPublic: true,
            createdBy: String(data.createdBy || ''),
            createdAtMs: tsToMs(data.createdAt),
          };
        });

        if (initialNotifLoadedRef.current) {
          const currentSub = activePushSubRef.current;
          for (const item of list) {
            if (!seenNotifIdsRef.current.has(item.id)) {
              seenNotifIdsRef.current.add(item.id);
              const itemSection = notifTypeToSection(item.type);
              const sectionAllowed =
                !currentSub ||
                currentSub.sections.length === 0 ||
                currentSub.sections.includes(itemSection);

              if (sectionAllowed) {
                pushToast(item.title, item.message, 'alert');
                if (currentSub?.enabled) {
                  void showInstantBrowserNotification({
                    title: item.title,
                    body: item.message,
                    url: item.postId ? `/post/${encodeURIComponent(item.postId)}` : '/alerts',
                    tag: item.id,
                    requireInteraction: item.priority === 'high',
                  });
                }
              }
            }
          }
        } else {
          for (const item of list) seenNotifIdsRef.current.add(item.id);
          initialNotifLoadedRef.current = true;
        }

        setFirestoreNotifs(list);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, 'notifications');
      }
    );

    return () => unsub();
  }, [pushToast, reportListenerError]);

  // Real-time listeners for signed-in verified user (/users/{uid}, savedJobs, studyLogs)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || profileReadyUid !== user.uid) return;

    const userPath = `users/${user.uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const prof: UserProfile = {
          uid: String(d.uid || user.uid),
          displayName: String(d.displayName || user.displayName || 'Aspirant'),
          email: String(d.email || user.email || ''),
          preferredLanguage:
            d.preferredLanguage === 'hi' || d.preferredLanguage === 'mr'
              ? d.preferredLanguage
              : 'en',
          preferredTheme:
            d.preferredTheme === 'dark' || d.preferredTheme === 'system'
              ? d.preferredTheme
              : 'light',
          targetCategories: Array.isArray(d.targetCategories)
            ? (d.targetCategories as ExamCategory[])
            : [],
          preferredState: String(d.preferredState || 'All India'),
          alertsEnabled: Boolean(d.alertsEnabled),
          createdAtMs: tsToMs(d.createdAt),
          updatedAtMs: tsToMs(d.updatedAt),
        };
        setUserProfile(prof);
      },
      (error) => {
        reportListenerError(error, OperationType.GET, userPath);
      }
    );

    const savedJobsPath = `users/${user.uid}/savedJobs`;
    const savedJobsQuery = query(
      collection(db, 'users', user.uid, 'savedJobs'),
      where('userId', '==', user.uid),
      limit(100)
    );
    const unsubSaved = onSnapshot(
      savedJobsQuery,
      (snap) => {
        const items: SavedJob[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            userId: String(data.userId || user.uid),
            postId: String(data.postId || d.id),
            postTitle: String(data.postTitle || ''),
            organization: String(data.organization || ''),
            section: (data.section as PostSection) || 'latest_job',
            category: String(data.category || 'SSC'),
            lastDate: String(data.lastDate || ''),
            stage: (data.stage as ApplicationStage) || 'saved',
            preparationProgress: Number(data.preparationProgress || 0),
            notes: String(data.notes || ''),
            reminderDate: String(data.reminderDate || ''),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setCloudSavedJobs(items);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, savedJobsPath);
      }
    );

    const studyLogsPath = `users/${user.uid}/studyLogs`;
    const studyLogsQuery = query(
      collection(db, 'users', user.uid, 'studyLogs'),
      where('userId', '==', user.uid),
      limit(200)
    );
    const unsubLogs = onSnapshot(
      studyLogsQuery,
      (snap) => {
        const items: StudyLog[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            userId: String(data.userId || user.uid),
            date: String(data.date || ''),
            category: String(data.category || 'SSC'),
            studyMinutes: Number(data.studyMinutes || 0),
            mockScore: Number(data.mockScore || 0),
            activityType: (data.activityType as StudyActivityType) || 'study',
            note: String(data.note || ''),
            createdAtMs: tsToMs(data.createdAt),
          };
        });
        items.sort((a, b) => a.date.localeCompare(b.date));
        setCloudStudyLogs(items);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, studyLogsPath);
      }
    );

    const pushSubsPath = `users/${user.uid}/pushSubscriptions`;
    const pushSubsQuery = query(
      collection(db, 'users', user.uid, 'pushSubscriptions'),
      where('userId', '==', user.uid),
      limit(10)
    );
    const unsubPushSubs = onSnapshot(
      pushSubsQuery,
      (snap) => {
        const items: PushSubscriptionRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const rawMode = String(data.deliveryMode || 'realtime_browser_push');
          const deliveryMode: PushDeliveryMode =
            rawMode === 'fcm_web_push' ? 'fcm_web_push' : 'realtime_browser_push';
          const rawPerm = String(data.permission || 'default');
          const permission: PushPermissionState =
            rawPerm === 'granted' || rawPerm === 'denied' || rawPerm === 'unsupported'
              ? rawPerm
              : 'default';
          return {
            id: String(data.id || d.id),
            userId: String(data.userId || user.uid),
            fcmToken: String(data.fcmToken || ''),
            deliveryMode,
            enabled: Boolean(data.enabled),
            categories: Array.isArray(data.categories)
              ? (data.categories as ExamCategory[])
              : [],
            sections: Array.isArray(data.sections)
              ? (data.sections as PostSection[])
              : DEFAULT_PUSH_SECTIONS,
            deviceLabel: String(data.deviceLabel || 'Web Browser'),
            permission,
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setCloudPushSubs(items);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, pushSubsPath);
      }
    );

    const remindersPath = `users/${user.uid}/scheduledReminders`;
    const remindersQuery = query(
      collection(db, 'users', user.uid, 'scheduledReminders'),
      where('userId', '==', user.uid),
      limit(100)
    );
    const unsubReminders = onSnapshot(
      remindersQuery,
      (snap) => {
        const items: ScheduledExamReminder[] = snap.docs.map((d) => {
          const data = d.data();
          const rawStatus = String(data.status || 'scheduled');
          const status: ReminderStatus =
            rawStatus === 'sent' || rawStatus === 'paused' || rawStatus === 'cancelled'
              ? rawStatus
              : 'scheduled';
          const rawChannel = String(data.channel || 'realtime_browser_push');
          const channel: PushDeliveryMode =
            rawChannel === 'fcm_web_push' ? 'fcm_web_push' : 'realtime_browser_push';
          return {
            id: String(data.id || d.id),
            userId: String(data.userId || user.uid),
            postId: String(data.postId || ''),
            examTitle: String(data.examTitle || ''),
            organization: String(data.organization || ''),
            examDateIso: String(data.examDateIso || ''),
            examTime: sanitizeExamTime(String(data.examTime || DEFAULT_EXAM_TIME)),
            leadHours: clampInt(Number(data.leadHours || DEFAULT_LEAD_HOURS), 1, 168),
            scheduledForMs: Number(data.scheduledForMs || 0),
            status,
            channel,
            sentAtMs: Number(data.sentAtMs || 0),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        items.sort((a, b) => a.scheduledForMs - b.scheduledForMs);
        setCloudScheduledReminders(items);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, remindersPath);
      }
    );

    return () => {
      unsubProfile();
      unsubSaved();
      unsubLogs();
      unsubPushSubs();
      unsubReminders();
    };
  }, [authReady, user, profileReadyUid, reportListenerError]);

  // Listen for foreground Firebase Cloud Messaging payloads when tab is active
  useEffect(() => {
    return listenToForegroundMessages((payload) => {
      const title =
        payload.notification?.title ||
        payload.data?.title ||
        'Indian Stats — New Job Alert';
      const body =
        payload.notification?.body ||
        payload.data?.body ||
        payload.data?.message ||
        'A new recruitment notice or exam update is now live.';
      const targetUrl =
        payload.fcmOptions?.link ||
        payload.data?.url ||
        (payload.data?.postId
          ? `/post/${encodeURIComponent(payload.data.postId)}`
          : '/alerts');

      pushToast(title, body, 'alert');
      void showInstantBrowserNotification({
        title,
        body,
        url: targetUrl,
        tag: payload.data?.tag || payload.data?.postId || `fcm-${Date.now()}`,
        requireInteraction: payload.data?.priority === 'high',
      });
    });
  }, [pushToast]);

  // Real-time listener for Admin Reports (only when verified admin)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAdminReports([]);
      return;
    }

    const reportsQuery = query(
      collection(db, 'adminReports'),
      where('generatedBy', '==', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      reportsQuery,
      (snap) => {
        const reps: AdminReport[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            title: String(data.title || ''),
            reportType: (data.reportType as ReportType) || 'full_portal_snapshot',
            totalPosts: Number(data.totalPosts || 0),
            totalVacancies: Number(data.totalVacancies || 0),
            activeJobsCount: Number(data.activeJobsCount || 0),
            resultsCount: Number(data.resultsCount || 0),
            admitCardsCount: Number(data.admitCardsCount || 0),
            generatedBy: String(data.generatedBy || ''),
            generatedByEmail: String(data.generatedByEmail || ''),
            notes: String(data.notes || ''),
            createdAtMs: tsToMs(data.createdAt),
          };
        });
        reps.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminReports(reps);
      },
      (error) => {
        reportListenerError(error, OperationType.LIST, 'adminReports');
      }
    );

    return () => unsub();
  }, [authReady, user, isAdmin, reportListenerError]);

  // Automatic live sync from backend Sarkari Result mirror (/api/live-sync/posts)
  const applyLiveSyncPayload = useCallback(
    (payload: LiveSyncApiResponse) => {
      if (!payload || !Array.isArray(payload.posts)) return;

      const incomingPosts: SarkariPost[] = payload.posts
        .filter((p): p is SarkariPost => Boolean(p && typeof p.id === 'string' && typeof p.title === 'string'))
        .map((p) => ({
          ...p,
          source: 'live_sync',
        }));

      const incomingNotifs: LiveNotification[] = Array.isArray(payload.notifications)
        ? payload.notifications.filter(
            (n): n is LiveNotification => Boolean(n && typeof n.id === 'string' && typeof n.title === 'string')
          )
        : [];

      if (incomingPosts.length > 0) {
        setLiveSyncedPosts((prev) => {
          // Preserve any on-demand hydrated links if the incoming post hasn't changed timestamp
          const prevById = new Map(prev.map((item) => [item.id, item]));
          return incomingPosts.map((nextItem) => {
            const existing = prevById.get(nextItem.id);
            if (
              existing &&
              existing.updatedAtMs === nextItem.updatedAtMs &&
              (!nextItem.importantLinks || nextItem.importantLinks.length === 0) &&
              existing.importantLinks &&
              existing.importantLinks.length > 0
            ) {
              return {
                ...nextItem,
                applyUrl: existing.applyUrl || nextItem.applyUrl,
                admitCardUrl: existing.admitCardUrl || nextItem.admitCardUrl,
                notificationUrl: existing.notificationUrl || nextItem.notificationUrl,
                officialWebsite: existing.officialWebsite || nextItem.officialWebsite,
                importantLinks: existing.importantLinks,
                startDate: existing.startDate || nextItem.startDate,
                lastDate: existing.lastDate || nextItem.lastDate,
                examDate: existing.examDate || nextItem.examDate,
                admitCardDate: existing.admitCardDate || nextItem.admitCardDate,
                vacancies: existing.vacancies || nextItem.vacancies,
                ageLimit: existing.ageLimit || nextItem.ageLimit,
                applicationFee: existing.applicationFee || nextItem.applicationFee,
              };
            }
            return nextItem;
          });
        });
      }

      if (incomingNotifs.length > 0) {
        if (liveSyncInitializedRef.current) {
          const fresh = incomingNotifs.filter((item) => !seenNotifIdsRef.current.has(item.id));
          for (const item of fresh) {
            seenNotifIdsRef.current.add(item.id);
          }
          if (fresh.length > 0) {
            const newest = fresh[0];
            const currentSub = activePushSubRef.current;
            const itemSection = notifTypeToSection(newest.type);
            const sectionAllowed =
              !currentSub ||
              currentSub.sections.length === 0 ||
              currentSub.sections.includes(itemSection);

            if (sectionAllowed) {
              pushToast(newest.title, newest.message, 'alert');
              if (currentSub?.enabled) {
                void showInstantBrowserNotification({
                  title: newest.title,
                  body: newest.message,
                  url: newest.postId ? `/post/${encodeURIComponent(newest.postId)}` : '/alerts',
                  tag: newest.id,
                  requireInteraction: newest.priority === 'high',
                });
              }
            }
          }
        } else {
          for (const item of incomingNotifs) {
            seenNotifIdsRef.current.add(item.id);
          }
        }
        setLiveSyncedNotifs(incomingNotifs);
      }

      liveSyncInitializedRef.current = true;
      lastLiveFetchRef.current = Date.now();
      setLiveSyncMeta({
        lastSyncedAt: Number(payload.lastSyncedAt || Date.now()),
        nextSyncAt: Number(payload.nextSyncAt || Date.now() + 5 * 60 * 1000),
        totalSynced: Number(payload.totalSynced ?? incomingPosts.length),
        hydratedCount: Number(payload.hydratedCount ?? 0),
        syncing: Boolean(payload.syncing),
      });
    },
    [pushToast]
  );

  const fetchLiveSyncPosts = useCallback(async () => {
    try {
      const res = await fetch('/api/live-sync/posts', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as LiveSyncApiResponse;
      applyLiveSyncPayload(data);
    } catch {
      // Keep cached/Firestore notices seamlessly available when offline or restarting
    }
  }, [applyLiveSyncPayload]);

  useEffect(() => {
    if (!isOnline) return;
    void fetchLiveSyncPosts();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLiveSyncPosts();
      }
    }, 3 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLiveFetchRef.current > 60_000) {
        void fetchLiveSyncPosts();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isOnline, fetchLiveSyncPosts]);

  const refreshLiveSync = useCallback(async (): Promise<number> => {
    setLiveSyncMeta((prev) => ({ ...prev, syncing: true }));
    try {
      const res = await fetch('/api/live-sync/refresh', {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        pushToast('Sync unavailable', 'Could not reach live feed right now.', 'alert');
        return 0;
      }
      const data = (await res.json()) as LiveSyncApiResponse;
      applyLiveSyncPayload(data);
      const count = Number(data.totalSynced ?? data.posts?.length ?? 0);
      pushToast(
        'Live feed updated',
        `${count} latest recruitment, result & admit card updates synced automatically.`,
        'success'
      );
      return count;
    } catch {
      pushToast('Sync unavailable', 'Please check your internet connection and retry.', 'alert');
      return 0;
    } finally {
      setLiveSyncMeta((prev) => ({ ...prev, syncing: false }));
    }
  }, [applyLiveSyncPayload, pushToast]);

  const hydratePostDetails = useCallback(async (postId: string): Promise<void> => {
    const cleanId = postId.trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) return;
    try {
      const res = await fetch(`/api/live-sync/post/${encodeURIComponent(cleanId)}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { post?: SarkariPost };
      if (!data.post || !data.post.id) return;
      const hydrated: SarkariPost = {
        ...data.post,
        source: 'live_sync',
      };
      setLiveSyncedPosts((prev) => {
        const exists = prev.some((item) => item.id === hydrated.id);
        if (!exists) return [hydrated, ...prev];
        return prev.map((item) => (item.id === hydrated.id ? hydrated : item));
      });
    } catch {
      // ignore transient network errors on background detail hydration
    }
  }, []);

  // Merge live Firestore posts, automatic live-synced updates, and seed catalog
  const firestorePostIds = useMemo(
    () => new Set(firestorePosts.map((p) => p.id)),
    [firestorePosts]
  );

  const posts = useMemo(() => {
    const map = new Map<string, SarkariPost>();
    const normalizeLinks = (post: SarkariPost): SarkariPost => {
      const cleanedImportantLinks = Array.isArray(post.importantLinks)
        ? post.importantLinks
            .map((item) => ({
              label: clampString(item.label, 120),
              url: resolveOfficialUrl(item.url, ''),
            }))
            .filter((item) => item.label.length > 0 && item.url.startsWith('https://'))
        : undefined;

      return {
        ...post,
        applyUrl: resolveOfficialUrl(post.applyUrl || post.officialWebsite, 'https://www.india.gov.in/'),
        admitCardUrl: post.admitCardUrl ? resolveOfficialUrl(post.admitCardUrl, '') : '',
        notificationUrl: post.notificationUrl ? resolveOfficialUrl(post.notificationUrl, '') : '',
        officialWebsite: post.officialWebsite ? resolveOfficialUrl(post.officialWebsite, '') : '',
        importantLinks: cleanedImportantLinks,
      };
    };

    const normalizeTitleKey = (title: string) =>
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const liveTitleKeys = new Set(liveSyncedPosts.map((p) => normalizeTitleKey(p.title)));

    for (const seed of SEED_POSTS) {
      if (!liveTitleKeys.has(normalizeTitleKey(seed.title))) {
        map.set(seed.id, normalizeLinks(seed));
      }
    }
    for (const cached of cachedPostsFallback) {
      if (!map.has(cached.id) && !liveTitleKeys.has(normalizeTitleKey(cached.title))) {
        map.set(cached.id, normalizeLinks(cached));
      }
    }
    for (const synced of liveSyncedPosts) {
      map.set(synced.id, normalizeLinks(synced));
    }
    for (const live of firestorePosts) {
      map.set(live.id, normalizeLinks(live));
    }
    const merged = Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return merged;
  }, [cachedPostsFallback, liveSyncedPosts, firestorePosts]);

  // Cache merged posts to localStorage for instant cold offline boot
  useEffect(() => {
    if (posts.length > 0) {
      try {
        localStorage.setItem(LS_CACHED_POSTS, JSON.stringify(posts.slice(0, 120)));
      } catch {
        // ignore quota limits
      }
    }
  }, [posts]);

  // Merge notifications
  const notifications = useMemo(() => {
    const map = new Map<string, LiveNotification>();
    for (const seed of SEED_NOTIFICATIONS) {
      map.set(seed.id, seed);
    }
    for (const synced of liveSyncedNotifs) {
      map.set(synced.id, synced);
    }
    for (const live of firestoreNotifs) {
      map.set(live.id, live);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [liveSyncedNotifs, firestoreNotifs]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotifIds.has(n.id)).length,
    [notifications, readNotifIds]
  );

  const savedJobs = user && user.emailVerified ? cloudSavedJobs : localSavedJobs;
  const studyLogs = user && user.emailVerified ? cloudStudyLogs : localStudyLogs;
  const scheduledReminders =
    user && user.emailVerified ? cloudScheduledReminders : localScheduledReminders;

  const deviceSubscriptions = useMemo<PushSubscriptionRecord[]>(() => {
    if (user && user.emailVerified) {
      return cloudPushSubs;
    }
    return localPushSub ? [localPushSub] : [];
  }, [user, cloudPushSubs, localPushSub]);

  const pushSubscription = useMemo<PushSubscriptionRecord | null>(() => {
    if (user && user.emailVerified) {
      return cloudPushSubs.find((s) => s.id === pushDeviceId) || null;
    }
    return localPushSub;
  }, [user, cloudPushSubs, pushDeviceId, localPushSub]);

  useEffect(() => {
    activePushSubRef.current = pushSubscription;
  }, [pushSubscription]);

  const isJobSaved = useCallback(
    (postId: string) => {
      const cleanId = sanitizeId(postId, 64);
      return savedJobs.some((s) => s.postId === postId || s.postId === cleanId || s.id === cleanId);
    },
    [savedJobs]
  );

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      if (user && user.emailVerified && profileReadyUid === user.uid) {
        updateDoc(doc(db, 'users', user.uid), {
          preferredLanguage: lang,
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Language sync skipped:', err));
      }
    },
    [user, profileReadyUid]
  );

  const setTheme = useCallback(
    (nextTheme: ThemePreference) => {
      setThemeState(nextTheme);
      if (user && user.emailVerified && profileReadyUid === user.uid) {
        updateDoc(doc(db, 'users', user.uid), {
          preferredTheme: nextTheme,
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Theme sync skipped:', err));
      }
    },
    [user, profileReadyUid]
  );

  const toggleDarkMode = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        pushToast(
          'Signed in with Google',
          `Cloud sync enabled for ${result.user.displayName || result.user.email}`,
          'success'
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed-by-user')) {
        pushToast('Sign-in failed', msg, 'alert');
      }
    }
  }, [pushToast]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      pushToast('Signed out', 'Switched to local offline mode.', 'info');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign out';
      pushToast('Sign-out failed', msg, 'alert');
    }
  }, [pushToast]);

  const updateUserPreferences = useCallback(
    async (prefs: {
      targetCategories?: ExamCategory[];
      preferredState?: string;
      alertsEnabled?: boolean;
    }) => {
      if (!user || !user.emailVerified) return;
      const path = `users/${user.uid}`;
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (prefs.targetCategories) {
        payload.targetCategories = prefs.targetCategories.slice(0, 10);
      }
      if (prefs.preferredState) {
        payload.preferredState = clampMinMax(prefs.preferredState, 2, 60, 'All India');
      }
      if (typeof prefs.alertsEnabled === 'boolean') {
        payload.alertsEnabled = prefs.alertsEnabled;
      }
      try {
        await ensureUserProfileDoc(user);
        await updateDoc(doc(db, 'users', user.uid), payload);
        pushToast('Preferences synced', 'Cloud alert & category settings updated.', 'success');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync preference changes to cloud.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, ensureUserProfileDoc, pushToast]
  );

  const subscribeToPushAlerts = useCallback(
    async (options?: {
      categories?: ExamCategory[];
      sections?: PostSection[];
    }): Promise<boolean> => {
      setPushBusy(true);
      try {
        const result = await subscribeToFirebasePush();
        setPushPermission(result.permission);
        setPushFallbackHint(result.fallbackReason || null);

        if (result.permission === 'denied') {
          pushToast(
            'Browser notifications blocked',
            'Allow notifications for this site in your browser settings to receive push alerts.',
            'alert'
          );
          return false;
        }

        const chosenCategories = (
          options?.categories ??
          pushSubscription?.categories ??
          userProfile?.targetCategories ??
          (['SSC', 'UPSC', 'Railway'] as ExamCategory[])
        ).slice(0, 10);

        const chosenSections = (
          options?.sections ??
          pushSubscription?.sections ??
          DEFAULT_PUSH_SECTIONS
        )
          .filter((s): s is PostSection => ALL_SECTIONS.includes(s))
          .slice(0, 6);

        const deviceLabel = getFriendlyDeviceLabel();
        const now = Date.now();

        if (!user || !user.emailVerified) {
          const record: PushSubscriptionRecord = {
            id: pushDeviceId,
            userId: 'guest',
            fcmToken: result.fcmToken,
            deliveryMode: result.deliveryMode,
            enabled: true,
            categories: chosenCategories,
            sections: chosenSections,
            deviceLabel,
            permission: result.permission,
            createdAtMs: localPushSub?.createdAtMs || now,
            updatedAtMs: now,
          };
          setLocalPushSub(record);
          pushToast(
            result.deliveryMode === 'fcm_web_push'
              ? 'Firebase Push Alerts active'
              : 'Real-time Job Alerts active',
            result.deliveryMode === 'fcm_web_push'
              ? 'Registered with Firebase Cloud Messaging on this device.'
              : 'Instant real-time browser notifications are enabled on this device.',
            'success'
          );
          return true;
        }

        const subId = sanitizeId(pushDeviceId, 64);
        const path = `users/${user.uid}/pushSubscriptions/${subId}`;
        const subRef = doc(db, 'users', user.uid, 'pushSubscriptions', subId);
        try {
          await ensureUserProfileDoc(user);
          const existingSnap = await getDoc(subRef);

          if (existingSnap.exists()) {
            await updateDoc(subRef, {
              fcmToken: clampString(result.fcmToken, 512),
              deliveryMode: result.deliveryMode,
              enabled: true,
              categories: chosenCategories,
              sections: chosenSections,
              deviceLabel: clampMinMax(deviceLabel, 1, 80, 'Web Browser'),
              permission: result.permission,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(subRef, {
              id: subId,
              userId: user.uid,
              fcmToken: clampString(result.fcmToken, 512),
              deliveryMode: result.deliveryMode,
              enabled: true,
              categories: chosenCategories,
              sections: chosenSections,
              deviceLabel: clampMinMax(deviceLabel, 1, 80, 'Web Browser'),
              permission: result.permission,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await updateDoc(doc(db, 'users', user.uid), {
            alertsEnabled: true,
            updatedAt: serverTimestamp(),
          }).catch(() => {});

          pushToast(
            result.deliveryMode === 'fcm_web_push'
              ? 'Firebase Push Alerts active'
              : 'Real-time Job Alerts synced',
            result.deliveryMode === 'fcm_web_push'
              ? 'FCM token registered and synced to your cloud profile.'
              : 'Device subscribed to live job alerts and synced to cloud.',
            'success'
          );
          return true;
        } catch (error) {
          if (isTransientOfflineError(error)) {
            pushToast('Offline mode', 'Reconnect to sync push alert subscription to cloud.', 'alert');
            return false;
          }
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      } finally {
        setPushBusy(false);
      }
    },
    [user, userProfile, pushDeviceId, pushSubscription, localPushSub, ensureUserProfileDoc, pushToast]
  );

  const unsubscribeFromPushAlerts = useCallback(
    async (targetSubscriptionId?: string): Promise<void> => {
      const targetId = sanitizeId(targetSubscriptionId || pushDeviceId, 64);
      const isCurrentDevice = targetId === pushDeviceId;
      setPushBusy(true);
      try {
        if (isCurrentDevice) {
          await unsubscribeFromFirebasePush(Boolean(pushSubscription?.fcmToken));
        }

        if (!user || !user.emailVerified) {
          setLocalPushSub(null);
          pushToast('Push alerts paused', 'Unsubscribed on this browser.', 'info');
          return;
        }

        const path = `users/${user.uid}/pushSubscriptions/${targetId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'pushSubscriptions', targetId));
          if (isCurrentDevice && cloudPushSubs.length <= 1) {
            await updateDoc(doc(db, 'users', user.uid), {
              alertsEnabled: false,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          pushToast(
            isCurrentDevice ? 'Push alerts unsubscribed' : 'Device removed',
            isCurrentDevice
              ? 'This device will no longer receive instant job push alerts.'
              : 'Selected device subscription removed from your account.',
            'info'
          );
        } catch (error) {
          if (isTransientOfflineError(error)) {
            pushToast('Offline mode', 'Reconnect to remove push alert subscription from cloud.', 'alert');
            return;
          }
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } finally {
        setPushBusy(false);
      }
    },
    [user, pushDeviceId, pushSubscription, cloudPushSubs.length, pushToast]
  );

  const updatePushTopics = useCallback(
    async (updates: {
      categories?: ExamCategory[];
      sections?: PostSection[];
    }): Promise<void> => {
      const nextCategories = (
        updates.categories ??
        pushSubscription?.categories ??
        userProfile?.targetCategories ??
        []
      ).slice(0, 10);

      const nextSections = (
        updates.sections ??
        pushSubscription?.sections ??
        DEFAULT_PUSH_SECTIONS
      )
        .filter((s): s is PostSection => ALL_SECTIONS.includes(s))
        .slice(0, 6);

      if (!user || !user.emailVerified) {
        setLocalPushSub((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            categories: nextCategories,
            sections: nextSections,
            updatedAtMs: Date.now(),
          };
        });
        pushToast('Alert filters updated', 'Updated alert topics for this device.', 'success');
        return;
      }

      if (updates.categories) {
        const userPath = `users/${user.uid}`;
        try {
          await ensureUserProfileDoc(user);
          await updateDoc(doc(db, 'users', user.uid), {
            targetCategories: nextCategories,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isTransientOfflineError(error)) {
            pushToast('Offline mode', 'Reconnect to sync alert category filters.', 'alert');
            return;
          }
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }

      if (pushSubscription) {
        const subId = sanitizeId(pushSubscription.id, 64);
        const subPath = `users/${user.uid}/pushSubscriptions/${subId}`;
        const subRef = doc(db, 'users', user.uid, 'pushSubscriptions', subId);
        try {
          await ensureUserProfileDoc(user);
          const subSnap = await getDoc(subRef);
          if (subSnap.exists()) {
            await updateDoc(subRef, {
              categories: nextCategories,
              sections: nextSections,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          if (isTransientOfflineError(error)) {
            pushToast('Offline mode', 'Reconnect to sync push subscription topics.', 'alert');
            return;
          }
          handleFirestoreError(error, OperationType.UPDATE, subPath);
        }
      }

      pushToast('Alert topics synced', 'Your push subscription filters are up to date.', 'success');
    },
    [user, userProfile, pushSubscription, ensureUserProfileDoc, pushToast]
  );

  const sendTestPushAlert = useCallback(async (): Promise<void> => {
    const samplePost = posts.find((p) => p.section === 'latest_job') || posts[0];
    const title = samplePost
      ? `New Job Alert: ${clampString(samplePost.title, 72)}`
      : 'Indian Stats — Live Job Alert Test';
    const body = samplePost
      ? `${samplePost.organization} · ${samplePost.category} · Instant push alerts are active on this device.`
      : 'Instant push notifications are configured and active on this device.';
    const url = samplePost ? `/post/${encodeURIComponent(samplePost.id)}` : '/alerts';

    const delivered = await showInstantBrowserNotification({
      title,
      body,
      url,
      tag: `test-alert-${Date.now()}`,
    });

    pushToast(
      delivered ? 'Test push alert sent' : 'In-app test alert triggered',
      delivered
        ? 'Check your browser notification tray to verify delivery.'
        : 'Browser notifications are not granted here, so the alert appeared in-app.',
      'success'
    );
  }, [posts, pushToast]);

  const markReminderSent = useCallback(
    async (reminder: ScheduledExamReminder, sentAtMs: number) => {
      const safeSentMs = clampInt(sentAtMs, 1, MAX_SCHEDULED_MS);
      if (!user || !user.emailVerified) {
        setLocalScheduledReminders((prev) =>
          prev.map((item) =>
            item.id === reminder.id
              ? { ...item, status: 'sent', sentAtMs: safeSentMs, updatedAtMs: safeSentMs }
              : item
          )
        );
        return;
      }

      const cleanId = sanitizeId(reminder.id, 64);
      const path = `users/${user.uid}/scheduledReminders/${cleanId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'scheduledReminders', cleanId), {
          status: 'sent',
          sentAtMs: safeSentMs,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn(`Could not mark scheduled reminder sent (${path}):`, error);
      }
    },
    [user]
  );

  // Real-time 24-hour exam reminder dispatch monitor (in-memory timer over synced reminders; zero extra Firestore reads)
  useEffect(() => {
    const checkDueReminders = async () => {
      const nowMs = Date.now();
      for (const reminder of scheduledReminders) {
        if (!isReminderDueNow(reminder, nowMs)) continue;
        if (dispatchedReminderIdsRef.current.has(reminder.id)) continue;

        dispatchedReminderIdsRef.current.add(reminder.id);
        const payload = buildExamReminderPushPayload(reminder);
        await showInstantBrowserNotification({
          title: payload.title,
          body: payload.body,
          url: payload.url,
          tag: payload.tag,
          requireInteraction: true,
        });
        pushToast(payload.title, payload.body, 'alert');
        await markReminderSent(reminder, nowMs);
      }
    };

    void checkDueReminders();
    const timer = window.setInterval(() => {
      void checkDueReminders();
    }, 60 * 1000);

    return () => window.clearInterval(timer);
  }, [scheduledReminders, markReminderSent, pushToast]);

  const scheduleExamReminder = useCallback(
    async (input: {
      postId: string;
      examTitle: string;
      organization: string;
      examDateIso: string;
      examTime?: string;
      leadHours?: number;
      ensurePushEnabled?: boolean;
    }): Promise<ScheduledExamReminder | null> => {
      const cleanPostId = sanitizeId(input.postId, 64);
      const examDateIso = (input.examDateIso ?? '').trim();
      if (!VALID_DATE_REGEX.test(examDateIso)) {
        pushToast('Invalid exam date', 'Choose a valid YYYY-MM-DD exam date to schedule a reminder.', 'alert');
        return null;
      }

      const examTime = sanitizeExamTime(input.examTime ?? DEFAULT_EXAM_TIME);
      const leadHours = clampInt(input.leadHours ?? DEFAULT_LEAD_HOURS, 1, 168);
      const rawScheduledForMs = computeScheduledTriggerMs(examDateIso, examTime, leadHours);
      const scheduledForMs = clampInt(rawScheduledForMs, MIN_REMINDER_MS, MAX_SCHEDULED_MS);
      const reminderId = buildReminderDocId(cleanPostId);
      const cleanTitle = clampMinMax(input.examTitle, 2, 180, 'Saved Government Exam');
      const cleanOrg = clampMinMax(input.organization, 2, 120, 'Official Board');

      if (input.ensurePushEnabled && !activePushSubRef.current?.enabled) {
        try {
          await subscribeToPushAlerts();
        } catch {
          // Continue scheduling the exam reminder even if push permission/sync is unavailable
        }
      }

      const channel: PushDeliveryMode =
        activePushSubRef.current?.deliveryMode === 'fcm_web_push'
          ? 'fcm_web_push'
          : 'realtime_browser_push';

      dispatchedReminderIdsRef.current.delete(reminderId);
      const nowMs = Date.now();

      if (!user || !user.emailVerified) {
        const existing = localScheduledReminders.find((r) => r.id === reminderId);
        const record: ScheduledExamReminder = {
          id: reminderId,
          userId: 'guest',
          postId: cleanPostId,
          examTitle: cleanTitle,
          organization: cleanOrg,
          examDateIso,
          examTime,
          leadHours,
          scheduledForMs,
          status: 'scheduled',
          channel,
          sentAtMs: 0,
          createdAtMs: existing?.createdAtMs ?? nowMs,
          updatedAtMs: nowMs,
        };
        setLocalScheduledReminders((prev) =>
          [record, ...prev.filter((r) => r.id !== reminderId)].sort(
            (a, b) => a.scheduledForMs - b.scheduledForMs
          )
        );
        pushToast(
          `${leadHours}h exam push reminder scheduled`,
          `${cleanTitle} · Exam on ${examDateIso} at ${examTime}`,
          'success'
        );
        return record;
      }

      const path = `users/${user.uid}/scheduledReminders/${reminderId}`;
      const ref = doc(db, 'users', user.uid, 'scheduledReminders', reminderId);
      const localExisting = cloudScheduledReminders.find((r) => r.id === reminderId);
      let wroteAsUpdate = false;

      try {
        await ensureUserProfileDoc(user);
        const existingSnap = await getDoc(ref);
        const remoteStatus = existingSnap.exists() ? String(existingSnap.data()?.status || '') : '';

        if (existingSnap.exists() && remoteStatus !== 'cancelled') {
          wroteAsUpdate = true;
          await updateDoc(ref, {
            examTitle: cleanTitle,
            organization: cleanOrg,
            examDateIso,
            examTime,
            leadHours,
            scheduledForMs,
            status: 'scheduled',
            channel,
            sentAtMs: 0,
            updatedAt: serverTimestamp(),
          });
        } else {
          if (existingSnap.exists() && remoteStatus === 'cancelled') {
            await deleteDoc(ref);
          }
          await setDoc(ref, {
            id: reminderId,
            userId: user.uid,
            postId: cleanPostId,
            examTitle: cleanTitle,
            organization: cleanOrg,
            examDateIso,
            examTime,
            leadHours,
            scheduledForMs,
            status: 'scheduled',
            channel,
            sentAtMs: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const record: ScheduledExamReminder = {
          id: reminderId,
          userId: user.uid,
          postId: cleanPostId,
          examTitle: cleanTitle,
          organization: cleanOrg,
          examDateIso,
          examTime,
          leadHours,
          scheduledForMs,
          status: 'scheduled',
          channel,
          sentAtMs: 0,
          createdAtMs: localExisting?.createdAtMs ?? nowMs,
          updatedAtMs: nowMs,
        };
        pushToast(
          `${leadHours}h exam push reminder synced`,
          `${cleanTitle} · Exam on ${examDateIso} at ${examTime}`,
          'success'
        );
        return record;
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync exam reminders to cloud.', 'alert');
          return null;
        }
        handleFirestoreError(
          error,
          wroteAsUpdate ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
        return null;
      }
    },
    [
      user,
      localScheduledReminders,
      cloudScheduledReminders,
      ensureUserProfileDoc,
      subscribeToPushAlerts,
      pushToast,
    ]
  );

  const scheduleAllSavedExamReminders = useCallback(async (): Promise<number> => {
    if (savedJobs.length === 0) {
      pushToast(
        'No saved exams yet',
        'Bookmark an exam from the Portal or Exam Calendar first to schedule 24-hour reminders.',
        'info'
      );
      return 0;
    }

    if (!activePushSubRef.current?.enabled) {
      try {
        await subscribeToPushAlerts();
      } catch {
        // Continue scheduling reminders even if push registration is unavailable
      }
    }

    const postMap = new Map<string, SarkariPost>();
    for (const p of posts) postMap.set(p.id, p);

    let scheduledCount = 0;
    for (const job of savedJobs) {
      const reminderId = buildReminderDocId(job.postId);
      const alreadyActive = scheduledReminders.some(
        (r) => r.id === reminderId && r.status === 'scheduled'
      );
      if (alreadyActive) continue;

      const resolved = resolveExamDateForSavedJob(job, postMap.get(job.postId));
      const created = await scheduleExamReminder({
        postId: job.postId,
        examTitle: job.postTitle,
        organization: job.organization,
        examDateIso: resolved.examDateIso,
        examTime: DEFAULT_EXAM_TIME,
        leadHours: DEFAULT_LEAD_HOURS,
        ensurePushEnabled: false,
      });
      if (created) scheduledCount += 1;
    }

    if (scheduledCount === 0) {
      pushToast(
        'All saved exams already scheduled',
        'Every saved exam already has an active 24-hour push reminder.',
        'info'
      );
    } else {
      pushToast(
        `Scheduled ${scheduledCount} exam ${scheduledCount === 1 ? 'reminder' : 'reminders'}`,
        'You will receive a push notification 24 hours before each saved exam date.',
        'success'
      );
    }

    return scheduledCount;
  }, [savedJobs, posts, scheduledReminders, subscribeToPushAlerts, scheduleExamReminder, pushToast]);

  const updateReminderStatus = useCallback(
    async (reminderId: string, nextStatus: ReminderStatus) => {
      const cleanId = sanitizeId(reminderId, 64);
      if (nextStatus === 'scheduled') {
        dispatchedReminderIdsRef.current.delete(cleanId);
      }

      if (!user || !user.emailVerified) {
        setLocalScheduledReminders((prev) =>
          prev.map((item) =>
            item.id === cleanId
              ? {
                  ...item,
                  status: nextStatus,
                  sentAtMs: nextStatus === 'scheduled' ? 0 : item.sentAtMs,
                  updatedAtMs: Date.now(),
                }
              : item
          )
        );
        pushToast(
          nextStatus === 'paused'
            ? 'Exam reminder paused'
            : nextStatus === 'scheduled'
              ? 'Exam reminder re-armed'
              : 'Reminder status updated',
          undefined,
          'info'
        );
        return;
      }

      const path = `users/${user.uid}/scheduledReminders/${cleanId}`;
      const ref = doc(db, 'users', user.uid, 'scheduledReminders', cleanId);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          pushToast('Reminder not found', 'This reminder has already been removed.', 'info');
          return;
        }
        if (String(snap.data()?.status || '') === 'cancelled' && !isAdmin) {
          pushToast(
            'Reminder already cancelled',
            'Schedule a fresh reminder to re-arm alerts for this exam.',
            'info'
          );
          return;
        }
        await updateDoc(ref, {
          status: nextStatus,
          ...(nextStatus === 'scheduled' ? { sentAtMs: 0 } : {}),
          updatedAt: serverTimestamp(),
        });
        pushToast(
          nextStatus === 'paused'
            ? 'Exam reminder paused'
            : nextStatus === 'scheduled'
              ? 'Exam reminder active again'
              : 'Reminder updated',
          undefined,
          'info'
        );
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to update reminder status.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, pushToast]
  );

  const deleteScheduledReminder = useCallback(
    async (reminderId: string) => {
      const cleanId = sanitizeId(reminderId, 64);
      dispatchedReminderIdsRef.current.delete(cleanId);

      if (!user || !user.emailVerified) {
        setLocalScheduledReminders((prev) => prev.filter((item) => item.id !== cleanId));
        pushToast('Scheduled reminder removed', undefined, 'info');
        return;
      }

      const path = `users/${user.uid}/scheduledReminders/${cleanId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'scheduledReminders', cleanId));
        pushToast('Scheduled reminder removed', undefined, 'info');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to remove this scheduled reminder.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, pushToast]
  );

  const previewScheduledReminderPush = useCallback(
    async (reminderId: string) => {
      const reminder = scheduledReminders.find((r) => r.id === reminderId);
      if (!reminder) return;
      const payload = buildExamReminderPushPayload(reminder);
      const shown = await showInstantBrowserNotification({
        title: `[Preview] ${payload.title}`,
        body: payload.body,
        url: payload.url,
        tag: `preview-${payload.tag}-${Date.now()}`,
        requireInteraction: false,
      });
      pushToast(
        shown ? '24h Exam Reminder Push Preview Sent' : payload.title,
        shown ? payload.body : `${payload.body} (Grant browser notifications for system tray alerts.)`,
        'success'
      );
    },
    [scheduledReminders, pushToast]
  );

  const toggleSaveJob = useCallback(
    async (post: SarkariPost) => {
      const docId = sanitizeId(post.id, 64);
      const exists = savedJobs.some((j) => j.id === docId || j.postId === post.id);

      if (!user || !user.emailVerified) {
        if (exists) {
          setLocalSavedJobs((prev) => prev.filter((j) => j.postId !== post.id && j.id !== docId));
          pushToast('Removed from Saved Jobs', post.title, 'info');
        } else {
          const item: SavedJob = {
            id: docId,
            userId: 'guest',
            postId: docId,
            postTitle: clampString(post.title, 180),
            organization: clampString(post.organization, 120),
            section: post.section,
            category: clampString(post.category, 40),
            lastDate: clampString(post.lastDate, 32),
            stage: 'saved',
            preparationProgress: 10,
            notes: '',
            reminderDate: clampString(post.lastDate, 32),
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
          setLocalSavedJobs((prev) => [item, ...prev]);
          pushToast('Saved to Dashboard', post.title, 'success');
        }
        return;
      }

      const path = `users/${user.uid}/savedJobs/${docId}`;
      const ref = doc(db, 'users', user.uid, 'savedJobs', docId);
      let attemptedDelete = exists;
      try {
        await ensureUserProfileDoc(user);
        const existingSnap = await getDoc(ref);

        if (exists || existingSnap.exists()) {
          if (exists) {
            attemptedDelete = true;
            await deleteDoc(ref);
            pushToast('Removed from Cloud Dashboard', post.title, 'info');
          } else {
            pushToast('Already saved in Cloud Dashboard', post.title, 'info');
          }
        } else {
          attemptedDelete = false;
          await setDoc(ref, {
            id: docId,
            userId: user.uid,
            postId: docId,
            postTitle: clampMinMax(post.title, 2, 180, 'Official Notice'),
            organization: clampMinMax(post.organization, 2, 120, 'Official Board'),
            section: toValidSection(post.section),
            category: clampMinMax(post.category, 2, 40, 'SSC'),
            lastDate: clampString(post.lastDate, 32),
            stage: 'saved',
            preparationProgress: 10,
            notes: '',
            reminderDate: clampString(post.lastDate, 32),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          pushToast('Saved & Synced to Cloud', post.title, 'success');
        }
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync saved jobs to cloud.', 'alert');
          return;
        }
        handleFirestoreError(error, attemptedDelete ? OperationType.DELETE : OperationType.CREATE, path);
      }
    },
    [savedJobs, user, ensureUserProfileDoc, pushToast]
  );

  const updateSavedJob = useCallback(
    async (
      savedJobId: string,
      updates: {
        stage: ApplicationStage;
        preparationProgress: number;
        notes: string;
        reminderDate: string;
      }
    ) => {
      const cleanId = sanitizeId(savedJobId, 64);
      const cleanProgress = clampInt(updates.preparationProgress, 0, 100);
      const cleanNotes = clampString(updates.notes, 500);
      const cleanReminder = clampString(updates.reminderDate, 32);

      if (!user || !user.emailVerified) {
        setLocalSavedJobs((prev) =>
          prev.map((j) =>
            j.id === cleanId
              ? {
                  ...j,
                  stage: updates.stage,
                  preparationProgress: cleanProgress,
                  notes: cleanNotes,
                  reminderDate: cleanReminder,
                  updatedAtMs: Date.now(),
                }
              : j
          )
        );
        pushToast('Progress updated', 'Saved locally on this device.', 'success');
        return;
      }

      const path = `users/${user.uid}/savedJobs/${cleanId}`;
      const ref = doc(db, 'users', user.uid, 'savedJobs', cleanId);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          pushToast('Saved job not found', 'This item was removed from your dashboard.', 'info');
          return;
        }
        if (String(snap.data()?.stage || '') === 'selected' && !isAdmin) {
          pushToast(
            'Milestone locked',
            'Jobs marked as Selected are locked to preserve your final outcome.',
            'info'
          );
          return;
        }
        await updateDoc(ref, {
          stage: updates.stage,
          preparationProgress: cleanProgress,
          notes: cleanNotes,
          reminderDate: cleanReminder,
          updatedAt: serverTimestamp(),
        });
        pushToast('Dashboard synced', 'Application progress updated in cloud.', 'success');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync dashboard changes.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, pushToast]
  );

  const removeSavedJob = useCallback(
    async (savedJobId: string) => {
      const cleanId = sanitizeId(savedJobId, 64);
      if (!user || !user.emailVerified) {
        setLocalSavedJobs((prev) => prev.filter((j) => j.id !== cleanId));
        pushToast('Removed from Dashboard', undefined, 'info');
        return;
      }
      const path = `users/${user.uid}/savedJobs/${cleanId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savedJobs', cleanId));
        pushToast('Removed from Dashboard', undefined, 'info');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to remove this saved job from cloud.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, pushToast]
  );

  const addStudyLog = useCallback(
    async (entry: {
      date: string;
      category: string;
      studyMinutes: number;
      mockScore: number;
      activityType: StudyActivityType;
      note: string;
    }) => {
      const logId = sanitizeId(
        `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        64
      );
      const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(entry.date)
        ? entry.date
        : new Date().toISOString().slice(0, 10);
      const cleanMinutes = clampInt(entry.studyMinutes, 0, 1440);
      const cleanScore = clampInt(entry.mockScore, 0, 100);
      const cleanCat = clampMinMax(entry.category, 2, 40, 'SSC');
      const cleanNote = clampString(entry.note, 200);

      if (!user || !user.emailVerified) {
        const newLog: StudyLog = {
          id: logId,
          userId: 'guest',
          date: safeDate,
          category: cleanCat,
          studyMinutes: cleanMinutes,
          mockScore: cleanScore,
          activityType: entry.activityType,
          note: cleanNote,
          createdAtMs: Date.now(),
        };
        setLocalStudyLogs((prev) => [...prev, newLog].sort((a, b) => a.date.localeCompare(b.date)));
        pushToast('Activity logged', `${cleanMinutes} mins recorded locally.`, 'success');
        return;
      }

      const path = `users/${user.uid}/studyLogs/${logId}`;
      try {
        // Ensure parent user doc exists (Master Gate)
        await ensureUserProfileDoc(user);

        await setDoc(doc(db, 'users', user.uid, 'studyLogs', logId), {
          id: logId,
          userId: user.uid,
          date: safeDate,
          category: cleanCat,
          studyMinutes: cleanMinutes,
          mockScore: cleanScore,
          activityType: entry.activityType,
          note: cleanNote,
          createdAt: serverTimestamp(),
        });
        pushToast('Activity logged & synced', `${cleanMinutes} mins added to analytics.`, 'success');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync your study log to cloud.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user, ensureUserProfileDoc, pushToast]
  );

  const deleteStudyLog = useCallback(
    async (logId: string) => {
      const cleanId = sanitizeId(logId, 64);
      if (!user || !user.emailVerified) {
        setLocalStudyLogs((prev) => prev.filter((l) => l.id !== cleanId));
        return;
      }
      const path = `users/${user.uid}/studyLogs/${cleanId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'studyLogs', cleanId));
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to delete this study log from cloud.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, pushToast]
  );

  const publishPost = useCallback(
    async (input: NewPostInput) => {
      if (!user || !isAdmin) {
        pushToast('Admin access required', 'Only verified portal admins can publish live posts.', 'alert');
        return;
      }

      const slug =
        input.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 42) || 'notice';
      const postId = sanitizeId(`${slug}_${Date.now().toString().slice(-6)}`, 64);
      const safeApply = sanitizeHttpsUrl(
        resolveOfficialUrl(input.applyUrl, input.applyUrl),
        300,
        'https://www.india.gov.in/'
      );
      const safeVacancies = clampInt(input.vacancies, 0, 10000000);

      const postPayload = {
        id: postId,
        title: clampMinMax(input.title, 4, 180, 'Official Recruitment Notice'),
        titleHi: clampMinMax(input.titleHi || input.title, 4, 180, 'Official Recruitment Notice'),
        titleMr: clampMinMax(input.titleMr || input.title, 4, 180, 'Official Recruitment Notice'),
        organization: clampMinMax(input.organization, 2, 120, 'Official Board'),
        section: toValidSection(input.section),
        category: toValidCategory(input.category),
        state: clampMinMax(input.state, 2, 60, 'All India'),
        qualification: toValidQualification(input.qualification),
        vacancies: safeVacancies,
        ageLimit: clampString(input.ageLimit, 80),
        applicationFee: clampString(input.applicationFee, 160),
        salaryRange: clampString(input.salaryRange || input.payScale || '', 100),
        payScale: clampString(input.payScale || input.salaryRange || '', 100),
        payLevel: clampString(input.payLevel || '', 80),
        inHandEstimate: clampString(input.inHandEstimate || '', 80),
        startDate: clampString(input.startDate, 32),
        lastDate: clampString(input.lastDate, 32),
        examDate: clampString(input.examDate, 60),
        admitCardDate: clampString(input.admitCardDate, 60),
        applyUrl: safeApply,
        admitCardUrl: sanitizeHttpsUrl(resolveOfficialUrl(input.admitCardUrl, ''), 300, ''),
        notificationUrl: sanitizeHttpsUrl(resolveOfficialUrl(input.notificationUrl, ''), 300, ''),
        officialWebsite: sanitizeHttpsUrl(resolveOfficialUrl(input.officialWebsite, ''), 200, ''),
        summary: clampString(input.summary, 600),
        summaryHi: clampString(input.summaryHi || input.summary, 600),
        isNew: true,
        isFeatured: Boolean(input.isFeatured),
        isPublic: true,
        status: toValidPostStatus(input.status),
        viewCount: 0,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const postPath = `posts/${postId}`;
      try {
        await setDoc(doc(db, 'posts', postId), postPayload);

        if (input.broadcastAlert) {
          const notifId = sanitizeId(`alert_${postId.slice(0, 48)}`, 64);
          const notifType: LiveNotification['type'] =
            input.section === 'result'
              ? 'result'
              : input.section === 'admit_card'
                ? 'admit_card'
                : input.section === 'answer_key'
                  ? 'answer_key'
                  : 'job';

          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            postId,
            title: clampMinMax(input.title, 4, 160, 'Official Recruitment Notice'),
            titleHi: clampMinMax(input.titleHi || input.title, 4, 160, 'Official Recruitment Notice'),
            message: clampMinMax(
              `${input.organization} — ${safeVacancies > 0 ? `${safeVacancies.toLocaleString()} posts · ` : ''}Last Date: ${input.lastDate || 'Check portal'}`,
              4,
              320,
              'Official recruitment notice published.'
            ),
            messageHi: clampMinMax(
              `${input.organization} — ${safeVacancies > 0 ? `${safeVacancies.toLocaleString()} पद · ` : ''}अंतिम तिथि: ${input.lastDate || 'पोर्टल देखें'}`,
              4,
              320,
              'आधिकारिक भर्ती सूचना प्रकाशित की गई।'
            ),
            type: notifType,
            priority: 'high',
            isPublic: true,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }

        pushToast('Published live', 'Notice and real-time alert synced across all clients.', 'success');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to publish this notice live.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, postPath);
      }
    },
    [user, isAdmin, pushToast]
  );

  const updatePostLinks = useCallback(
    async (post: SarkariPost, updates: UpdatePostLinksInput): Promise<boolean> => {
      if (!user || !isAdmin) {
        pushToast('Admin access required', 'Only verified portal admins can update live links.', 'alert');
        return false;
      }

      const rawApply = (updates.applyUrl ?? '').trim();
      const safeApply = sanitizeHttpsUrl(resolveOfficialUrl(rawApply, rawApply), 300, '');
      if (!safeApply || safeApply.length < 8) {
        pushToast(
          'Invalid Apply URL',
          'Direct Apply / Official link must be a valid https:// URL.',
          'alert'
        );
        return false;
      }

      const normalizeOptional = (raw: string, maxLen: number): string | null => {
        const trimmed = (raw ?? '').trim();
        if (!trimmed) return '';
        const safe = sanitizeHttpsUrl(resolveOfficialUrl(trimmed, trimmed), maxLen, '');
        return safe ? safe : null;
      };

      const safeAdmit = normalizeOptional(updates.admitCardUrl, 300);
      const safeNotification = normalizeOptional(updates.notificationUrl, 300);
      const safeOfficial = normalizeOptional(updates.officialWebsite, 200);

      if (safeAdmit === null || safeNotification === null || safeOfficial === null) {
        pushToast(
          'Invalid HTTPS link',
          'All non-empty URLs must start with https:// (or leave optional links blank).',
          'alert'
        );
        return false;
      }

      const cleanId = sanitizeId(post.id, 64);
      const nextLastDate = clampString(updates.lastDate ?? post.lastDate, 32);
      const nextStatus = toValidPostStatus(updates.status ?? post.status);
      const postRef = doc(db, 'posts', cleanId);
      const postPath = `posts/${cleanId}`;
      let existsInCloud = firestorePostIds.has(cleanId);

      try {
        const existingSnap = await getDoc(postRef);
        existsInCloud = existingSnap.exists();

        if (existsInCloud) {
          await updateDoc(postRef, {
            applyUrl: safeApply,
            admitCardUrl: safeAdmit,
            notificationUrl: safeNotification,
            officialWebsite: safeOfficial,
            lastDate: nextLastDate,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(postRef, {
            id: cleanId,
            title: clampMinMax(post.title, 4, 180, 'Official Recruitment Notice'),
            titleHi: clampMinMax(post.titleHi || post.title, 4, 180, 'Official Recruitment Notice'),
            titleMr: clampMinMax(post.titleMr || post.title, 4, 180, 'Official Recruitment Notice'),
            organization: clampMinMax(post.organization, 2, 120, 'Official Board'),
            section: toValidSection(post.section),
            category: toValidCategory(post.category),
            state: clampMinMax(post.state, 2, 60, 'All India'),
            qualification: toValidQualification(post.qualification),
            vacancies: clampInt(post.vacancies, 0, 10000000),
            ageLimit: clampString(post.ageLimit, 80),
            applicationFee: clampString(post.applicationFee, 160),
            salaryRange: clampString(post.salaryRange, 100),
            payScale: clampString(post.payScale || '', 100),
            payLevel: clampString(post.payLevel || '', 80),
            inHandEstimate: clampString(post.inHandEstimate || '', 80),
            startDate: clampString(post.startDate, 32),
            lastDate: nextLastDate,
            examDate: clampString(post.examDate, 60),
            admitCardDate: clampString(post.admitCardDate, 60),
            applyUrl: safeApply,
            admitCardUrl: safeAdmit,
            notificationUrl: safeNotification,
            officialWebsite: safeOfficial,
            summary: clampString(post.summary, 600),
            summaryHi: clampString(post.summaryHi || post.summary, 600),
            isNew: Boolean(post.isNew),
            isFeatured: Boolean(post.isFeatured),
            isPublic: true,
            status: nextStatus,
            viewCount: clampInt(post.viewCount, 0, 100000000),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (updates.broadcastAlert) {
          const notifId = sanitizeId(
            `link_${cleanId.slice(0, 36)}_${Date.now().toString().slice(-6)}`,
            64
          );
          const notifType: LiveNotification['type'] =
            post.section === 'result'
              ? 'result'
              : post.section === 'admit_card'
                ? 'admit_card'
                : post.section === 'answer_key'
                  ? 'answer_key'
                  : 'job';

          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            postId: cleanId,
            title: clampMinMax(`Live Link Updated: ${post.title}`, 4, 160, 'Live Link Updated'),
            titleHi: clampMinMax(
              `लाइव लिंक अपडेट: ${post.titleHi || post.title}`,
              4,
              160,
              'लाइव लिंक अपडेट'
            ),
            message: clampMinMax(
              `${post.organization} — Direct official link verified and updated${nextLastDate ? ` · Last Date: ${nextLastDate}` : ''}.`,
              4,
              320,
              'Direct official link verified and updated.'
            ),
            messageHi: clampMinMax(
              `${post.organization} — आधिकारिक लाइव लिंक अपडेट किया गया${nextLastDate ? ` · अंतिम तिथि: ${nextLastDate}` : ''}।`,
              4,
              320,
              'आधिकारिक लाइव लिंक अपडेट किया गया।'
            ),
            type: notifType,
            priority: 'high',
            isPublic: true,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }

        pushToast(
          'Live links updated',
          updates.broadcastAlert
            ? 'Updated URLs synced in real time and alert broadcast to users.'
            : 'Updated official URLs synced across all connected clients.',
          'success'
        );
        return true;
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to sync link updates.', 'alert');
          return false;
        }
        handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, postPath);
      }
    },
    [user, isAdmin, firestorePostIds, pushToast]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!user || !isAdmin) return;
      const cleanId = sanitizeId(postId, 64);
      const path = `posts/${cleanId}`;
      try {
        await deleteDoc(doc(db, 'posts', cleanId));
        pushToast('Live post deleted', cleanId, 'info');
      } catch (error) {
        if (isTransientOfflineError(error)) {
          pushToast('Offline mode', 'Reconnect to delete this live post.', 'alert');
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, pushToast]
  );

  const syncDefaultCatalogToFirestore = useCallback(async () => {
    if (!user || !isAdmin) return 0;
    const candidates = SEED_POSTS.filter((p) => !firestorePostIds.has(sanitizeId(p.id, 64)));
    if (candidates.length === 0) {
      pushToast('Catalog already synced', 'All default notices are already live in Firestore.', 'info');
      return 0;
    }

    try {
      const checks = await Promise.all(
        candidates.map(async (p) => {
          const cleanId = sanitizeId(p.id, 64);
          const snap = await getDoc(doc(db, 'posts', cleanId));
          return snap.exists() ? null : { post: p, cleanId };
        })
      );
      const toSync = checks.filter(
        (entry): entry is { post: SarkariPost; cleanId: string } => entry !== null
      );

      if (toSync.length === 0) {
        pushToast('Catalog already synced', 'All default notices are already live in Firestore.', 'info');
        return 0;
      }

      const BATCH_LIMIT = 400;
      for (let i = 0; i < toSync.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        for (const { post: p, cleanId } of toSync.slice(i, i + BATCH_LIMIT)) {
          batch.set(doc(db, 'posts', cleanId), {
            id: cleanId,
            title: clampMinMax(p.title, 4, 180, 'Official Recruitment Notice'),
            titleHi: clampMinMax(p.titleHi || p.title, 4, 180, 'Official Recruitment Notice'),
            titleMr: clampMinMax(p.titleMr || p.title, 4, 180, 'Official Recruitment Notice'),
            organization: clampMinMax(p.organization, 2, 120, 'Official Board'),
            section: toValidSection(p.section),
            category: toValidCategory(p.category),
            state: clampMinMax(p.state, 2, 60, 'All India'),
            qualification: toValidQualification(p.qualification),
            vacancies: clampInt(p.vacancies, 0, 10000000),
            ageLimit: clampString(p.ageLimit, 80),
            applicationFee: clampString(p.applicationFee, 160),
            salaryRange: clampString(p.salaryRange, 100),
            payScale: clampString(p.payScale || '', 100),
            payLevel: clampString(p.payLevel || '', 80),
            inHandEstimate: clampString(p.inHandEstimate || '', 80),
            startDate: clampString(p.startDate, 32),
            lastDate: clampString(p.lastDate, 32),
            examDate: clampString(p.examDate, 60),
            admitCardDate: clampString(p.admitCardDate, 60),
            applyUrl: sanitizeHttpsUrl(p.applyUrl, 300, 'https://www.india.gov.in/'),
            admitCardUrl: sanitizeHttpsUrl(p.admitCardUrl, 300, ''),
            notificationUrl: sanitizeHttpsUrl(p.notificationUrl, 300, ''),
            officialWebsite: sanitizeHttpsUrl(p.officialWebsite, 200, ''),
            summary: clampString(p.summary, 600),
            summaryHi: clampString(p.summaryHi || p.summary, 600),
            isNew: Boolean(p.isNew),
            isFeatured: Boolean(p.isFeatured),
            isPublic: true,
            status: toValidPostStatus(p.status),
            viewCount: clampInt(p.viewCount, 0, 100000000),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      pushToast('Cloud sync complete', `${toSync.length} Sarkari notices published to Firestore.`, 'success');
      return toSync.length;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        pushToast('Offline mode', 'Reconnect to sync default catalog to cloud.', 'alert');
        return 0;
      }
      handleFirestoreError(error, OperationType.WRITE, 'posts');
    }
  }, [user, isAdmin, firestorePostIds, pushToast]);

  const syncLivePostsToFirestore = useCallback(async () => {
    if (!user || !isAdmin) return 0;
    const candidates = liveSyncedPosts
      .filter((p) => !firestorePostIds.has(sanitizeId(p.id, 64)))
      .slice(0, 25);
    if (candidates.length === 0) {
      pushToast(
        'Live feed already saved',
        'All recent live-synced updates are already stored in Firestore.',
        'info'
      );
      return 0;
    }

    try {
      const checks = await Promise.all(
        candidates.map(async (p) => {
          const cleanId = sanitizeId(p.id, 64);
          const snap = await getDoc(doc(db, 'posts', cleanId));
          return snap.exists() ? null : { post: p, cleanId };
        })
      );
      const toSync = checks.filter(
        (entry): entry is { post: SarkariPost; cleanId: string } => entry !== null
      );

      if (toSync.length === 0) {
        pushToast(
          'Live feed already saved',
          'All recent live-synced updates are already stored in Firestore.',
          'info'
        );
        return 0;
      }

      const batch = writeBatch(db);
      for (const { post: p, cleanId } of toSync) {
        batch.set(doc(db, 'posts', cleanId), {
          id: cleanId,
          title: clampMinMax(p.title, 4, 180, 'Official Recruitment Notice'),
          titleHi: clampMinMax(p.titleHi || p.title, 4, 180, 'Official Recruitment Notice'),
          titleMr: clampMinMax(p.titleMr || p.title, 4, 180, 'Official Recruitment Notice'),
          organization: clampMinMax(p.organization, 2, 120, 'Official Board'),
          section: toValidSection(p.section),
          category: toValidCategory(p.category),
          state: clampMinMax(p.state, 2, 60, 'All India'),
          qualification: toValidQualification(p.qualification),
          vacancies: clampInt(p.vacancies, 0, 10000000),
          ageLimit: clampString(p.ageLimit, 80),
          applicationFee: clampString(p.applicationFee, 160),
          salaryRange: clampString(p.salaryRange || '', 100),
          payScale: clampString(p.payScale || '', 100),
          payLevel: clampString(p.payLevel || '', 80),
          inHandEstimate: clampString(p.inHandEstimate || '', 80),
          startDate: clampString(p.startDate, 32),
          lastDate: clampString(p.lastDate, 32),
          examDate: clampString(p.examDate, 60),
          admitCardDate: clampString(p.admitCardDate, 60),
          applyUrl: sanitizeHttpsUrl(
            resolveOfficialUrl(p.applyUrl || p.officialWebsite, 'https://www.india.gov.in/'),
            300,
            'https://www.india.gov.in/'
          ),
          admitCardUrl: sanitizeHttpsUrl(resolveOfficialUrl(p.admitCardUrl, ''), 300, ''),
          notificationUrl: sanitizeHttpsUrl(resolveOfficialUrl(p.notificationUrl, ''), 300, ''),
          officialWebsite: sanitizeHttpsUrl(resolveOfficialUrl(p.officialWebsite, ''), 200, ''),
          summary: clampString(p.summary, 600),
          summaryHi: clampString(p.summaryHi || p.summary, 600),
          isNew: Boolean(p.isNew),
          isFeatured: Boolean(p.isFeatured),
          isPublic: true,
          status: toValidPostStatus(p.status),
          viewCount: clampInt(p.viewCount, 0, 100000000),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      pushToast(
        'Live updates saved to cloud',
        `${toSync.length} auto-synced updates published to Firestore.`,
        'success'
      );
      return toSync.length;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        pushToast('Offline mode', 'Reconnect to sync live updates to cloud.', 'alert');
        return 0;
      }
      handleFirestoreError(error, OperationType.WRITE, 'posts');
    }
  }, [user, isAdmin, liveSyncedPosts, firestorePostIds, pushToast]);

  const generateAdminReport = useCallback(
    async (reportType: ReportType, title: string, notes: string): Promise<AdminReport> => {
      const reportId = sanitizeId(`rep_${Date.now()}`, 64);
      const totalPosts = posts.length;
      const totalVacancies = posts.reduce(
        (acc, p) => acc + (Number.isFinite(p.vacancies) ? Math.max(0, Math.round(p.vacancies)) : 0),
        0
      );
      const activeJobsCount = posts.filter((p) => p.section === 'latest_job').length;
      const resultsCount = posts.filter((p) => p.section === 'result').length;
      const admitCardsCount = posts.filter((p) => p.section === 'admit_card').length;

      const reportObj: AdminReport = {
        id: reportId,
        title: clampMinMax(title, 3, 160, `Portal ${reportType.replace(/_/g, ' ')} Report`),
        reportType,
        totalPosts,
        totalVacancies,
        activeJobsCount,
        resultsCount,
        admitCardsCount,
        generatedBy: user?.uid || 'local_preview',
        generatedByEmail: clampString(user?.email || 'preview@local', 160),
        notes: clampString(notes, 500),
        createdAtMs: Date.now(),
      };

      if (user && isAdmin) {
        const path = `adminReports/${reportId}`;
        try {
          await setDoc(doc(db, 'adminReports', reportId), {
            id: reportId,
            title: reportObj.title,
            reportType: reportObj.reportType,
            totalPosts: clampInt(totalPosts, 0, 1000000),
            totalVacancies: clampInt(totalVacancies, 0, 100000000),
            activeJobsCount: clampInt(activeJobsCount, 0, 1000000),
            resultsCount: clampInt(resultsCount, 0, 1000000),
            admitCardsCount: clampInt(admitCardsCount, 0, 1000000),
            generatedBy: user.uid,
            generatedByEmail: clampMinMax(user.email, 3, 160, BOOTSTRAPPED_ADMIN_EMAIL),
            notes: reportObj.notes,
            createdAt: serverTimestamp(),
          });
          pushToast('Report saved to cloud', reportObj.title, 'success');
        } catch (error) {
          if (isTransientOfflineError(error)) {
            pushToast('Report generated locally', 'Reconnect to archive this report to cloud.', 'info');
            return reportObj;
          }
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        pushToast('Report generated', 'Ready for CSV export or print.', 'success');
      }

      return reportObj;
    },
    [posts, user, isAdmin, pushToast]
  );

  const markNotifRead = useCallback((id: string) => {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const markAllNotifsRead = useCallback(() => {
    setReadNotifIds(new Set(notifications.map((n) => n.id)));
  }, [notifications]);

  const getLocalizedTitle = useCallback(
    (post: SarkariPost) => {
      if (language === 'hi' && post.titleHi) return post.titleHi;
      if (language === 'mr' && post.titleMr) return post.titleMr;
      return post.title;
    },
    [language]
  );

  const getLocalizedSummary = useCallback(
    (post: SarkariPost) => {
      if (language === 'hi' && post.summaryHi) return post.summaryHi;
      return post.summary;
    },
    [language]
  );

  const value: PortalContextValue = {
    user,
    authReady,
    isAdmin,
    isOnline,
    userProfile,
    language,
    setLanguage,
    t: TRANSLATIONS[language],
    theme,
    resolvedTheme,
    setTheme,
    toggleDarkMode,
    posts,
    firestorePostIds,
    postsLoading,
    liveSyncMeta,
    refreshLiveSync,
    hydratePostDetails,
    syncLivePostsToFirestore,
    notifications,
    readNotifIds,
    unreadCount,
    markNotifRead,
    markAllNotifsRead,
    savedJobs,
    isJobSaved,
    toggleSaveJob,
    updateSavedJob,
    removeSavedJob,
    studyLogs,
    addStudyLog,
    deleteStudyLog,
    adminReports,
    publishPost,
    updatePostLinks,
    deletePost,
    syncDefaultCatalogToFirestore,
    generateAdminReport,
    signInWithGoogle,
    signOut,
    updateUserPreferences,
    pushDeviceId,
    pushSubscription,
    deviceSubscriptions,
    pushPermission,
    pushBusy,
    pushFallbackHint,
    subscribeToPushAlerts,
    unsubscribeFromPushAlerts,
    updatePushTopics,
    sendTestPushAlert,
    scheduledReminders,
    scheduleExamReminder,
    scheduleAllSavedExamReminders,
    updateReminderStatus,
    deleteScheduledReminder,
    previewScheduledReminderPush,
    toast,
    dismissToast,
    pushToast,
    getLocalizedTitle,
    getLocalizedSummary,
  };

  if (fatalError) {
    throw fatalError;
  }

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
};

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error('usePortal must be used within PortalProvider');
  }
  return ctx;
}
