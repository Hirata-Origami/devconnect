"use client";

import { useEffect } from "react";
import { markNoticesSeen } from "./actions";

/** Opening the page marks what's on it as read, up to the newest one shown. */
export function MarkSeen({ until }: { until: string }) {
  useEffect(() => {
    void markNoticesSeen(until);
  }, [until]);
  return null;
}
