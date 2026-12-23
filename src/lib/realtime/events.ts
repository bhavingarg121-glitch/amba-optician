import { EventEmitter } from "events";

export type RealtimeEventType =
  | "message:new"
  | "message:status"
  | "conversation:updated"
  | "notification:new"
  | "dashboard:refresh"
  | "automation:executed";

export interface RealtimeEvent {
  type: RealtimeEventType;
  storeId: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

const globalForRealtime = globalThis as unknown as {
  __ambaRealtimeBus?: EventEmitter;
};

const bus =
  globalForRealtime.__ambaRealtimeBus ??
  (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForRealtime.__ambaRealtimeBus = emitter;
    return emitter;
  })();

export function emitRealtimeEvent(
  type: RealtimeEventType,
  storeId: string,
  payload: Record<string, unknown> = {}
) {
  const event: RealtimeEvent = {
    type,
    storeId,
    payload,
    timestamp: new Date().toISOString(),
  };
  bus.emit("amba:event", event);
}

export function subscribeRealtimeEvents(
  listener: (event: RealtimeEvent) => void
): () => void {
  bus.on("amba:event", listener);
  return () => {
    bus.off("amba:event", listener);
  };
}
