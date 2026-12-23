"use client";

import { useEffect, useRef, useState } from "react";

export function useRealtimeStream(
  onEvent: (type: string, data: unknown) => void
) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onEvent);

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const es = new EventSource("/api/realtime/stream");

    es.addEventListener("connected", () => setConnected(true));
    es.onerror = () => setConnected(false);

    const events = [
      "message:new",
      "message:status",
      "conversation:updated",
      "notification:new",
      "dashboard:refresh",
      "automation:executed",
    ];

    const listeners = events.map((ev) => {
      const fn = (e: MessageEvent) => {
        try {
          handlerRef.current(ev, JSON.parse(e.data));
        } catch {
          handlerRef.current(ev, e.data);
        }
      };
      es.addEventListener(ev, fn);
      return { ev, fn };
    });

    return () => {
      listeners.forEach(({ ev, fn }) => es.removeEventListener(ev, fn));
      es.close();
    };
  }, []);

  return { connected };
}
