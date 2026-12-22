/* Shows push notices and opens the right page when one is clicked. Caches nothing. */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Show a plain notice below.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "DevConnect", {
      body: data.body || "Something new is waiting for you.",
      icon: "/icon.svg",
      data: { href: data.href || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.href || "/notifications", self.location.origin);
  const target = url.origin === self.location.origin ? url.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
      const tab = tabs.find((t) => t.url === target);
      return tab ? tab.focus() : self.clients.openWindow(target);
    }),
  );
});
