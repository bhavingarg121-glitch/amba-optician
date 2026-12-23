import { getCurrentSession } from "@/lib/auth/session";
import { subscribeRealtimeEvents } from "@/lib/realtime/events";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (eventName: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
            )
          );
        } catch {
          // Stream closed
        }
      };

      send("connected", {
        ok: true,
        storeId: session.storeId,
        timestamp: new Date().toISOString(),
      });

      const unsubscribe = subscribeRealtimeEvents((event) => {
        if (event.storeId === session.storeId) {
          send(event.type, event);
        }
      });

      const heartbeat = setInterval(() => {
        send("ping", { ts: Date.now() });
      }, 20000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
