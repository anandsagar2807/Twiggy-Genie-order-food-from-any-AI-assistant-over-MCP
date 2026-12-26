/**
 * Minimal SSE client for driving POST /api/genie/chat from Node, using the built-in
 * `fetch` (Node 18+) and a manual ReadableStream reader — mirrors apps/web/lib/genieChat.ts
 * but kept standalone here so /evals has no dependency on apps/web.
 */

export type GenieSseEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_start"; toolCallId: string; tool: string; args: Record<string, unknown> }
  | { type: "tool_end"; toolCallId: string; tool: string; ok: boolean; result: unknown }
  | { type: "cart_updated"; cart: unknown }
  | { type: "order_status"; orderId: string; status: string; etaMinutes?: number }
  | { type: "clarifying_question"; question: string }
  | { type: "order_preview"; preview: Record<string, unknown> }
  | { type: "usage"; inputTokens: number; outputTokens: number; model: string }
  | { type: "done"; finalText: string }
  | { type: "error"; message: string };

export async function streamGenieChat(
  apiBaseUrl: string,
  token: string,
  params: { conversationId: string; message: string },
  onEvent: (event: GenieSseEvent) => void
): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/api/genie/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(`Genie chat request failed with ${res.status}: ${body.message ?? "unknown error"}`);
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
      if (dataLines.length === 0) continue;

      try {
        onEvent(JSON.parse(dataLines.join("")) as GenieSseEvent);
      } catch {
        // skip malformed chunk
      }
    }
  }
}
