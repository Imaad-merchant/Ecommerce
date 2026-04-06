import { redis } from '@/lib/redis';
import { requireWorkspace, apiError } from '@/lib/api';

// ── GET /api/sse ───────────────────────────────────────────────
// Task 92: Server-Sent Events for real-time dashboard updates
export async function GET() {
  try {
    const session = await requireWorkspace();
    const workspaceId = session.user.workspaceId;

    const encoder = new TextEncoder();
    let isConnected = true;
    let subscriber: ReturnType<typeof redis.duplicate> | null = null;

    const stream = new ReadableStream({
      async start(controller) {
        // Send initial connection event
        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ workspaceId })}\n\n`)
        );

        // Create a dedicated Redis subscriber connection
        subscriber = redis.duplicate();

        const channel = `sse:${workspaceId}`;

        subscriber.on('message', (_chan: string, message: string) => {
          if (!isConnected) return;
          try {
            const parsed = JSON.parse(message) as { event: string; data: unknown };
            controller.enqueue(
              encoder.encode(`event: ${parsed.event}\ndata: ${JSON.stringify(parsed.data)}\n\n`)
            );
          } catch {
            controller.enqueue(
              encoder.encode(`event: message\ndata: ${message}\n\n`)
            );
          }
        });

        await subscriber.subscribe(channel);

        // Heartbeat every 30 seconds
        const heartbeat = setInterval(() => {
          if (!isConnected) {
            clearInterval(heartbeat);
            return;
          }
          try {
            controller.enqueue(encoder.encode(`:heartbeat\n\n`));
          } catch {
            clearInterval(heartbeat);
            isConnected = false;
          }
        }, 30_000);

        // Cleanup on abort
        const cleanup = () => {
          isConnected = false;
          clearInterval(heartbeat);
          if (subscriber) {
            subscriber.unsubscribe(channel).catch(() => {});
            subscriber.disconnect();
            subscriber = null;
          }
        };

        // AbortController support
        try {
          controller.enqueue(encoder.encode(''));
        } catch {
          cleanup();
        }
      },
      cancel() {
        isConnected = false;
        if (subscriber) {
          subscriber.disconnect();
          subscriber = null;
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable nginx buffering
      },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/sse]', err);
    return apiError('Failed to establish SSE connection', 500);
  }
}

// Utility: publish an event to a workspace's SSE channel
// Call this from workers/API routes to push real-time updates
export async function publishSSE(
  workspaceId: string,
  event: string,
  data: unknown
) {
  await redis.publish(
    `sse:${workspaceId}`,
    JSON.stringify({ event, data })
  );
}
