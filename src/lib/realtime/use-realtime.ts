"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function useRealtimeStream(
  onEvent: (type: string, data: unknown) => void
) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onEvent);

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    if (supabase) {
      const channel = supabase
        .channel("amba-store-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "customers" },
          (payload) => handlerRef.current("dashboard:refresh", { table: "customers", eventType: payload.eventType })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "purchases" },
          (payload) => handlerRef.current("dashboard:refresh", { table: "purchases", eventType: payload.eventType })
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (payload) => handlerRef.current("message:new", { table: "messages", id: (payload.new as { id?: string })?.id })
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "messages" },
          (payload) => handlerRef.current("message:status", { table: "messages", id: (payload.new as { id?: string })?.id })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "conversations" },
          (payload) => handlerRef.current("conversation:updated", { table: "conversations", eventType: payload.eventType })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications" },
          (payload) => handlerRef.current("notification:new", { table: "notifications", eventType: payload.eventType })
        )
        .subscribe((status) => {
          setConnected(status === "SUBSCRIBED");
        });

      return () => {
        supabase.removeChannel(channel);
      };
    }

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
