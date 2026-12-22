"use client";

import { useEffect, useState } from "react";
import { publicEnv } from "@/env/client";
import { button } from "@/components/ui";
import { removePushSubscription, savePushSubscription } from "./actions";

type Status = "checking" | "unsupported" | "blocked" | "off" | "on";

function toForm(values: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

export function PushToggle() {
  const [status, setStatus] = useState<Status>("checking");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = async (): Promise<Status> => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !publicEnv.vapidPublicKey
      ) {
        return "unsupported";
      }
      if (Notification.permission === "denied") return "blocked";
      const registration = await navigator.serviceWorker.getRegistration();
      return (await registration?.pushManager.getSubscription()) ? "on" : "off";
    };
    void check().then(setStatus);
  }, []);

  async function turnOn() {
    if ((await Notification.requestPermission()) !== "granted") return setStatus("blocked");
    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicEnv.vapidPublicKey,
    });
    const json = subscription.toJSON();
    const result = await savePushSubscription(
      {},
      toForm({
        endpoint: subscription.endpoint,
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
      }),
    );
    if (result.error) {
      await subscription.unsubscribe();
      throw new Error(result.fields?.endpoint ?? result.error);
    }
    setStatus("on");
  }

  async function turnOff() {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      await removePushSubscription({}, toForm({ endpoint: subscription.endpoint }));
      await subscription.unsubscribe();
    }
    setStatus("off");
  }

  async function run(change: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await change();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="min-w-60 flex-1">
        <p className="font-semibold">Push notices on this device</p>
        <p className="text-ink-quiet text-sm leading-relaxed" aria-live="polite">
          {
            {
              checking: "Checking this browser...",
              unsupported:
                "This browser can't receive push notices. On iPhone, add DevConnect to your home screen first.",
              blocked:
                "Your browser blocks notices from this site. Allow them in the site settings, then reload.",
              off: "Hear about requests, invites and messages when DevConnect is closed.",
              on: "On. Messages never show their text in the notice.",
            }[status]
          }
        </p>
        {error && (
          <p role="alert" className="text-danger text-sm font-medium">
            {error}
          </p>
        )}
      </div>
      {(status === "off" || status === "on") && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(status === "on" ? turnOff : turnOn)}
          className={button.smallSecondary}
        >
          {status === "on" ? "Turn off" : "Turn on"}
        </button>
      )}
    </div>
  );
}
