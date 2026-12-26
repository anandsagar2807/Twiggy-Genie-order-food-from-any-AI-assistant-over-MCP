/**
 * SSE event contract for the Genie agent (G1: Streaming Tool-Call Trace).
 *
 * Every event the agent loop emits is one of these typed shapes, serialized as
 * `data: <json>\n\n` on the response stream, so the UI can render every MCP tool call live
 * as it happens — not just the final answer.
 */

export type GenieSseEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_start"; toolCallId: string; tool: string; args: Record<string, unknown> }
  | {
      type: "tool_end";
      toolCallId: string;
      tool: string;
      ok: boolean;
      result: unknown;
    }
  | { type: "cart_updated"; cart: unknown }
  | { type: "order_status"; orderId: string; status: string; etaMinutes?: number }
  | { type: "clarifying_question"; question: string }
  | { type: "order_preview"; preview: GenieOrderPreviewCard }
  | { type: "usage"; inputTokens: number; outputTokens: number; model: string }
  | { type: "done"; finalText: string }
  | { type: "error"; message: string };

/** The structured preview card the UI renders before the user confirms an order — items,
 * total, ETA, and an explicit allergen-free badge (G3: Mandatory Preview-Before-Order). */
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

export class SseEmitter {
  constructor(private readonly write: (chunk: string) => void) {}

  send(event: GenieSseEvent) {
    this.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  comment(text: string) {
    this.write(`: ${text}\n\n`);
  }
}
