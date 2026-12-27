/**
 * SSE streaming client for the Genie agent endpoint (POST /api/genie/chat). Mirrors the
 * exact event contract apps/api/src/genie/sseEvents.ts defines — these types and the
 * backend's are kept in lockstep by hand since the two packages don't share a types
 * package in this monorepo yet.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export interface GenieOrderPreviewCard {
  confirmationId: string;
  restaurantName: string | null;
  items: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  taxes: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number | null;
  requiresHighValueAck: boolean;
  allergenFree: boolean;
  dietaryConstraints: { diet: string; allergens: string[] };
  expiresAt: string;
}

export type GenieSseEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_start"; toolCallId: string; tool: string; args: Record<string, unknown> }
  | { type: "tool_end"; toolCallId: string; tool: string; ok: boolean; result: unknown }
  | { type: "cart_updated"; cart: unknown }
  | { type: "order_status"; orderId: string; status: string; etaMinutes?: number }
  | { type: "clarifying_question"; question: string }
  | { type: "order_preview"; preview: GenieOrderPreviewCard }
  | { type: "done"; finalText: string }
  | { type: "error"; message: string };

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("tg_token");
  } catch {
    // See the identical guard in apps/web/lib/api.ts's getToken for why.
    return null;
  }
}

/**
 * Streams a Genie chat turn, calling `onEvent` for each parsed SSE event as it arrives.
 * Uses fetch + a manual ReadableStream reader (not EventSource) because EventSource can't
 * send a custom Authorization header, which this endpoint requires.
 */
export async function streamGenieChat(
  params: { conversationId: string; message: string },
  onEvent: (event: GenieSseEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}/api/genie/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(params),
    signal,
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(body.message ?? `Genie chat request failed with ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";

    for (const chunk of chunks) {
      const dataLines = chunk
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice("data: ".length));
      if (dataLines.length === 0) continue; // heartbeat/comment lines start with ":"

      try {
        const event = JSON.parse(dataLines.join("")) as GenieSseEvent;
        onEvent(event);
      } catch {
        // Ignore a malformed chunk rather than crashing the stream reader.
      }
    }
  }
}
