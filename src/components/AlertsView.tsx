import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  ExternalLink,
  Laptop,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_CATEGORIES,
  ALL_SECTIONS,
  ExamCategory,
  NotificationType,
  PostSection,
  SarkariPost,
} from '../types/portal';
import { hasConfiguredVapidKey } from '../utils/firebaseMessaging';
import { ExamReminderSchedulerCard } from './ExamReminderSchedulerCard';

interface AlertsViewProps {
  onSelectPost: (post: SarkariPost, openAdmitCardTab?: boolean) => void;
}

function formatRelativeTime(ms: number): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onSelectPost }) => {
  const {
    user,
    userProfile,
    language,
    t,
    posts,
    notifications,
    readNotifIds,
    markNotifRead,
    markAllNotifsRead,
    signInWithGoogle,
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
    pushToast,
  } = usePortal();

  const [typeFilter, setTypeFilter] = useState<NotificationType | 'all'>('all');

  const isSubscribed = Boolean(pushSubscription?.enabled);
  const vapidConfigured = hasConfiguredVapidKey();

  const selectedCategories: ExamCategory[] = useMemo(() => {
    if (pushSubscription?.categories && pushSubscription.categories.length > 0) {
      return pushSubscription.categories;
    }
    return userProfile?.targetCategories ?? [];
  }, [pushSubscription, userProfile]);

  const selectedSections: PostSection[] = useMemo(() => {
    if (pushSubscription?.sections) {
      return pushSubscription.sections;
    }
    return ['latest_job', 'result', 'admit_card', 'answer_key'];
  }, [pushSubscription]);

  const postMap = useMemo(() => {
    const map = new Map<string, SarkariPost>();
    for (const p of posts) map.set(p.id, p);
    return map;
  }, [posts]);

  const filteredNotifs = useMemo(() => {
    if (typeFilter === 'all') return notifications;
    return notifications.filter((n) => n.type === typeFilter);
  }, [notifications, typeFilter]);

  const sectionLabel = (section: PostSection): string => {
    switch (section) {
      case 'latest_job':
        return t.sectionLatestJob;
      case 'result':
        return t.sectionResult;
      case 'admit_card':
        return t.sectionAdmitCard;
      case 'answer_key':
        return t.sectionAnswerKey;
      case 'syllabus':
        return t.sectionSyllabus;
      case 'admission':
        return t.sectionAdmission;
    }
  };

  const typeLabel = (type: NotificationType): string => {
    switch (type) {
      case 'job':
        return t.sectionLatestJob;
      case 'result':
        return t.sectionResult;
      case 'admit_card':
        return t.sectionAdmitCard;
      case 'answer_key':
        return t.sectionAnswerKey;
      case 'deadline':
        return 'Closing Deadline';
    }
  };

  const handleSubscribe = async (options?: {
    categories?: ExamCategory[];
    sections?: PostSection[];
  }) => {
    try {
      await subscribeToPushAlerts(options);
    } catch {
      pushToast(
        'Subscription sync failed',
        'Could not save your push subscription. Please check your connection and try again.',
        'alert'
      );
    }
  };

  const handleUnsubscribe = async (targetSubscriptionId?: string) => {
    try {
      await unsubscribeFromPushAlerts(targetSubscriptionId);
    } catch {
      pushToast(
        'Unsubscribe failed',
        'Could not remove this push subscription right now. Please try again.',
        'alert'
      );
    }
  };

  const handleToggleCategory = async (cat: ExamCategory) => {
    const next = selectedCategories.includes(cat)
      ? selectedCategories.filter((c) => c !== cat)
      : [...selectedCategories, cat].slice(0, 10);

    try {
      if (!isSubscribed && !user) {
        await subscribeToPushAlerts({ categories: next, sections: selectedSections });
        return;
      }
      await updatePushTopics({ categories: next });
    } catch {
      pushToast(
        'Unable to update categories',
        'Could not sync your tracked exam categories right now.',
        'alert'
      );
    }
  };

  const handleToggleSection = async (sec: PostSection) => {
    const exists = selectedSections.includes(sec);
    const next = exists
      ? selectedSections.filter((s) => s !== sec)
      : [...selectedSections, sec].slice(0, 6);

    try {
      if (!isSubscribed) {
        await subscribeToPushAlerts({ categories: selectedCategories, sections: next });
        return;
      }
      await updatePushTopics({ sections: next });
    } catch {
      pushToast(
        'Unable to update alert streams',
        'Could not sync your alert stream settings right now.',
        'alert'
      );
    }
  };

  const statusLine = useMemo(() => {
    if (isSubscribed && pushSubscription?.deliveryMode === 'fcm_web_push') {
      return 'Active · Firebase Cloud Messaging';
    }
    if (isSubscribed) {
      return 'Active · Real-Time Browser Push';
    }
    if (pushPermission === 'denied') {
      return 'Blocked in Browser Settings';
    }
    return 'Not Subscribed on This Device';
  }, [isSubscribed, pushSubscription, pushPermission]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {t.alertsTitle}
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            {t.alertsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isSubscribed ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleSubscribe()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] disabled:opacity-60 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{pushBusy ? 'Subscribing...' : t.enableBrowserAlerts}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void sendTestPushAlert()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0F4D4A] disabled:opacity-60 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Send Test Alert</span>
            </button>
          )}
          <button
            type="button"
            onClick={markAllNotifsRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.markAllRead}</span>
          </button>
        </div>
      </div>

      {/* Type Filter Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto subtle-scroll pb-1">
        {(
          [
            { id: 'all', label: 'All Alerts' },
            { id: 'job', label: t.sectionLatestJob },
            { id: 'result', label: t.sectionResult },
            { id: 'admit_card', label: t.sectionAdmitCard },
            { id: 'deadline', label: 'Deadlines' },
            { id: 'answer_key', label: t.sectionAnswerKey },
          ] as { id: NotificationType | 'all'; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              typeFilter === tab.id
                ? 'bg-[#8B1E24] text-white dark:bg-[#C8373E]'
                : 'bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Primary Column: 24-Hour Exam Push Scheduler + Live Notification Stream */}
        <div className="lg:col-span-8 min-w-0 space-y-5 sm:space-y-6">
          <ExamReminderSchedulerCard variant="full" />

          <div className="min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] overflow-hidden">
          {filteredNotifs.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500 dark:text-stone-400">
              <Bell className="w-7 h-7 mx-auto mb-2 text-stone-400" aria-hidden="true" />
              No alerts in this category yet.
            </div>
          ) : (
            <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
              {filteredNotifs.map((n) => {
                const isUnread = !readNotifIds.has(n.id);
                const linkedPost = postMap.get(n.postId);
                const title = language === 'hi' && n.titleHi ? n.titleHi : n.title;
                const msg = language === 'hi' && n.messageHi ? n.messageHi : n.message;

                return (
                  <li
                    key={n.id}
                    className={`p-4 sm:p-5 transition-colors ${
                      isUnread
                        ? 'bg-[#FAF6F2] dark:bg-[#1C1F26]'
                        : 'bg-white dark:bg-[#161B22]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-stone-500 dark:text-stone-400 font-mono-tabular">
                          <span className="text-[#8B1E24] dark:text-[#F87171] font-semibold">
                            {typeLabel(n.type)}
                          </span>
                          {' · '}
                          {formatRelativeTime(n.createdAtMs)}
                          {n.priority === 'high' ? ' · Priority Alert' : ''}
                          {isUnread ? ' · Unread' : ''}
                        </p>
                        <h2 className="mt-1 text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                          {title}
                        </h2>
                        <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                          {msg}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {linkedPost && (
                        <button
                          type="button"
                          onClick={() => {
                            markNotifRead(n.id);
                            onSelectPost(linkedPost, n.type === 'admit_card');
                          }}
                          className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer"
                        >
                          <span>{t.viewDetails}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => markNotifRead(n.id)}
                          className="py-1 text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          </div>
        </div>

        {/* Right Sidebar: Firebase Messaging Push Subscription & Topic Preferences */}
        <aside className="lg:col-span-4 min-w-0 space-y-5">
          {/* Real-Time Push Subscription Card */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <p
                className={`text-xs font-semibold tracking-wide font-mono-tabular ${
                  isSubscribed
                    ? 'text-[#135E5A] dark:text-[#4FD1C5]'
                    : pushPermission === 'denied'
                    ? 'text-[#8B1E24] dark:text-[#F87171]'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {statusLine}
              </p>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Instant Job Push Alerts
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                Subscribe this browser via Firebase Messaging to receive instant alerts as soon as
                new recruitment notices, admit cards, or results are published.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isSubscribed ? (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleSubscribe()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pushBusy ? 'Enabling...' : 'Enable Push Alerts'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void sendTestPushAlert()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0F4D4A] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Send Test Alert</span>
                  </button>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void handleUnsubscribe()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unsubscribe</span>
                  </button>
                </>
              )}
            </div>

            {pushPermission === 'denied' && (
              <p className="text-xs text-[#8B1E24] dark:text-[#F87171] leading-relaxed border-t border-stone-200 dark:border-stone-800 pt-3">
                Notifications are blocked in your browser settings. Click the lock icon in your
                address bar, allow Notifications, and click Enable Push Alerts again.
              </p>
            )}

            {isSubscribed && !vapidConfigured && pushSubscription?.deliveryMode !== 'fcm_web_push' && (
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed border-t border-stone-200 dark:border-stone-800 pt-3">
                {pushFallbackHint ||
                  'Instant real-time alerts are active while this portal is open. Set VITE_FIREBASE_VAPID_KEY to enable closed-tab Firebase Cloud Messaging delivery.'}
              </p>
            )}

            {!user && (
              <div className="border-t border-stone-200 dark:border-stone-800 pt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Sign in to sync push subscriptions across devices.
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            )}

            {/* Alert Streams Toggle */}
            <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Alert Streams
              </h3>
              <div className="flex flex-wrap gap-2">
                {ALL_SECTIONS.map((sec) => {
                  const active = selectedSections.includes(sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleToggleSection(sec)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#135E5A] bg-[#135E5A] text-white dark:border-[#2C8C87] dark:bg-[#135E5A]'
                          : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      {sectionLabel(sec)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subscribed Devices List */}
            {deviceSubscriptions.length > 0 && (
              <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Subscribed Devices
                  </h3>
                  <span className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
                    {deviceSubscriptions.length}
                  </span>
                </div>
                <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
                  {deviceSubscriptions.map((sub) => {
                    const isCurrent = sub.id === pushDeviceId;
                    return (
                      <li
                        key={sub.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <Laptop
                            className="w-3.5 h-3.5 mt-0.5 text-stone-400 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                              {sub.deviceLabel}
                              {isCurrent ? ' (This device)' : ''}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400">
                              {sub.deliveryMode === 'fcm_web_push'
                                ? 'FCM Web Push'
                                : 'Real-Time Browser Push'}
                              {' · '}
                              {formatRelativeTime(sub.updatedAtMs)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={pushBusy}
                          onClick={() => void handleUnsubscribe(sub.id)}
                          aria-label={`Remove ${sub.deviceLabel}`}
                          className="p-1.5 rounded-md text-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* Cloud-Synced Exam Categories Card */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                  Tracked Exam Categories
                </h2>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                  Choose the recruitment boards you follow. Push filters sync automatically across
                  signed-in devices.
                </p>
              </div>
              <ShieldCheck
                className="w-4 h-4 text-[#135E5A] dark:text-[#4FD1C5] shrink-0 mt-0.5"
                aria-hidden="true"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {ALL_CATEGORIES.map((cat) => {
                const selected = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void handleToggleCategory(cat)}
                    className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#8B1E24] bg-[#8B1E24] text-white dark:border-[#E05A5F] dark:bg-[#C8373E]'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-500'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
