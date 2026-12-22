"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { publicEnv } from "@/env/client";

let client: SupabaseClient | undefined;
function getClient(): SupabaseClient | undefined {
  if (!publicEnv.supabaseUrl || !publicEnv.supabasePublishableKey) return undefined;
  return (client ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey));
}

/**
 * Listens to a private Realtime channel. Pings carry no content: they only say that
 * something changed. If the connection drops, `onPing` also runs when it comes back
 * and whenever the tab is shown again, so nothing is missed for long.
 */
export function useChannel(
  topic: string,
  onPing: () => void,
  events: Record<string, (payload: unknown) => void> = {},
) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const ping = useEffectEvent(onPing);
  const other = useEffectEvent((event: string, payload: unknown) => events[event]?.(payload));

  useEffect(() => {
    const supabase = getClient();
    if (!supabase) return;
    let stopped = false;
    let dropped = false;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channelRef.current = supabase
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event: "*" }, ({ event, payload }) =>
          event === "changed" ? ping() : other(event, payload),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            if (dropped) ping();
            dropped = false;
          } else {
            dropped = true;
          }
          document.documentElement.dataset[`live_${topic.split(":")[0]}`] = status;
        });
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (channelRef.current) void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    };
  }, [topic]);

  return channelRef;
}

let refreshTimer: ReturnType<typeof setTimeout> | undefined;
/** One re-render for a burst of pings (a message pings both its thread and its reader). */
export function refreshSoon(router: { refresh: () => void }) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => router.refresh(), 150);
}

/** Keeps the signed-in pages current: any ping for this person re-renders the route. */
export function LiveUpdates({ profileId }: { profileId: string }) {
  const router = useRouter();
  useChannel(`user:${profileId}`, () => refreshSoon(router));
  return null;
}
