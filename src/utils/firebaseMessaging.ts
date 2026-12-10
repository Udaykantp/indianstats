import {
  MessagePayload,
  Messaging,
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from 'firebase/messaging';
import { app } from '../firebase';
import {
  PushDeliveryMode,
  PushPermissionState,
  clampString,
  sanitizeId,
} from '../types/portal';

const LS_PUSH_DEVICE_ID = 'indian_stats_push_device_id_v1';
const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';

let messagingPromise: Promise<Messaging | null> | null = null;

export function getOrCreatePushDeviceId(): string {
  try {
    const existing = localStorage.getItem(LS_PUSH_DEVICE_ID);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const nextId = sanitizeId(`web_${randomPart}`, 64);
    localStorage.setItem(LS_PUSH_DEVICE_ID, nextId);
    return nextId;
  } catch {
    return sanitizeId(`web_${Date.now().toString(36)}`, 64);
  }
}

export function getFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Chrome';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

  let os = 'Web';
  if (ua.includes('Android')) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS X')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return clampString(`${browser} on ${os}`, 80) || 'Web Browser';
}

export function getNotificationPermissionSafe(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'unsupported';
}

export function hasConfiguredVapidKey(): boolean {
  const key = (import.meta.env.VITE_FIREBASE_VAPID_KEY ?? '').trim();
  return key.length >= 20;
}

async function getMessagingSafe(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null;
  if (!messagingPromise) {
    messagingPromise = isSupported()
      .then((supported) => (supported ? getMessaging(app) : null))
      .catch(() => null);
  }
  return messagingPromise;
}

async function getOrRegisterFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
    if (existing) return existing;
    return await navigator.serviceWorker.register(FCM_SW_URL, { scope: FCM_SW_SCOPE });
  } catch {
    return null;
  }
}

export interface SubscribePushResult {
  fcmToken: string;
  deliveryMode: PushDeliveryMode;
  permission: PushPermissionState;
  fallbackReason?: string;
}

export async function subscribeToFirebasePush(): Promise<SubscribePushResult> {
  let permission = getNotificationPermissionSafe();

  if (permission === 'default' && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const requested = await Notification.requestPermission();
      permission =
        requested === 'granted' || requested === 'denied' || requested === 'default'
          ? requested
          : 'unsupported';
    } catch {
      // Sandboxed iframe or browser blocked permission prompt; continue with in-app realtime fallback
    }
  }

  if (permission === 'denied') {
    return {
      fcmToken: '',
      deliveryMode: 'realtime_browser_push',
      permission: 'denied',
      fallbackReason: 'Browser notification permission is blocked in site settings.',
    };
  }

  if (permission === 'granted') {
    const messaging = await getMessagingSafe();
    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY ?? '').trim();

    if (messaging) {
      const swReg = await getOrRegisterFcmServiceWorker();
      try {
        const token = await getToken(messaging, {
          ...(vapidKey ? { vapidKey } : {}),
          ...(swReg ? { serviceWorkerRegistration: swReg } : {}),
        });

        if (token && token.trim().length > 0) {
          return {
            fcmToken: clampString(token, 512),
            deliveryMode: 'fcm_web_push',
            permission: 'granted',
          };
        }
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : 'Unable to register FCM Web Push token.';
        return {
          fcmToken: '',
          deliveryMode: 'realtime_browser_push',
          permission: 'granted',
          fallbackReason: !vapidKey
            ? 'Configure VITE_FIREBASE_VAPID_KEY to enable closed-tab Firebase Cloud Messaging.'
            : reason,
        };
      }
    }
  }

  return {
    fcmToken: '',
    deliveryMode: 'realtime_browser_push',
    permission,
    fallbackReason:
      permission === 'unsupported'
        ? 'Push API is not supported in this browser; instant real-time in-app alerts are active.'
        : 'Real-time Firestore alerts are active in this session.',
  };
}

export async function unsubscribeFromFirebasePush(hasFcmToken: boolean): Promise<void> {
  if (!hasFcmToken) return;
  try {
    const messaging = await getMessagingSafe();
    if (messaging) {
      await deleteToken(messaging);
    }
  } catch {
    // Ignore token deletion errors if token was already invalidated or browser restricts PushManager
  }
}

export function listenToForegroundMessages(
  onPayload: (payload: MessagePayload) => void
): () => void {
  let active = true;
  let unsubscribeFn: (() => void) | null = null;

  void getMessagingSafe().then((messaging) => {
    if (!active || !messaging) return;
    try {
      unsubscribeFn = onMessage(messaging, (payload) => {
        onPayload(payload);
      });
    } catch {
      // ignore unsupported messaging listener in restricted contexts
    }
  });

  return () => {
    active = false;
    if (unsubscribeFn) {
      unsubscribeFn();
      unsubscribeFn = null;
    }
  };
}

export async function showInstantBrowserNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  requireInteraction?: boolean;
}): Promise<boolean> {
  if (getNotificationPermissionSafe() !== 'granted') return false;

  const title = clampString(params.title, 120) || 'Indian Stats — Live Alert';
  const body = clampString(params.body, 260);
  const url = params.url || '/alerts';
  const tag = params.tag || `indian-stats-${Date.now()}`;

  try {
    const swReg = await getOrRegisterFcmServiceWorker();
    if (swReg && typeof swReg.showNotification === 'function') {
      await swReg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag,
        requireInteraction: Boolean(params.requireInteraction),
        data: { url },
      });
      return true;
    }
  } catch {
    // Fall back to Window Notification API below
  }

  try {
    const notif = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    notif.onclick = () => {
      window.focus();
      if (url && window.location.pathname !== url) {
        window.history.pushState({}, '', url);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
