// Self-contained Firebase Cloud Messaging (FCM) Web Push Service Worker
// Scoped to /firebase-cloud-messaging-push-scope so it operates cleanly alongside VitePWA /sw.js.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        notification: {
          title: 'Indian Stats — Live Job Alert',
          body: event.data.text() || 'A new recruitment notice or exam update has been posted.',
        },
      };
    }
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const fcmOptions = payload.fcmOptions || {};

  const title =
    notification.title ||
    data.title ||
    'Indian Stats — Live Recruitment Alert';
  const body =
    notification.body ||
    data.body ||
    data.message ||
    'New government job, admit card, or result update is now live.';
  const targetUrl =
    fcmOptions.link ||
    data.url ||
    (data.postId ? `/post/${encodeURIComponent(String(data.postId))}` : '/alerts');

  const options = {
    body,
    icon: notification.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: data.tag || data.postId || `indian-stats-${Date.now()}`,
    renotify: true,
    requireInteraction: data.priority === 'high',
    data: {
      url: targetUrl,
      postId: data.postId || '',
      section: data.section || '',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath =
    (event.notification && event.notification.data && event.notification.data.url) || '/alerts';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            if ('navigate' in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((navigated) => (navigated || client).focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
