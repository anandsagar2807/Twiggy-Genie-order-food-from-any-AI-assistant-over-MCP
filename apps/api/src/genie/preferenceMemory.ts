/**
 * Preference Memory (G2): loads the authenticated user's past orders directly from
 * MongoDB to personalize suggestions (e.g. "Want your usual Mysore Masala Dosa from
 * Chaat Hub 1?").
 *
 * Why this reads the DB directly instead of going through an MCP tool call: the MCP server
 * (apps/api/src/mcp/server.ts) intentionally exposes exactly 8 tools, none of which is
 * "list past orders" — track_order needs a specific order_id, it doesn't enumerate history.
 * Adding a 9th tool was out of scope for this change. This module is READ-ONLY personalization
 * context assembled BEFORE the agent loop starts (never a commerce mutation), so it doesn't
 * violate "don't bypass MCP for commerce actions" — every actual cart/order/tracking
 * operation the agent performs during the conversation still goes through genie/mcpClient.ts
 * and the real MCP tools, with every guardrail enforced. This module only ever reads the
 * calling user's own orders (scoped by userId, exactly like every MCP tool is).
 */
import { prisma } from "../lib/prisma";
import { config } from "../lib/config";

export interface PastOrderSummary {
  orderId: string;
  restaurantName: string;
  restaurantExternalId: string;
  items: Array<{ name: string; quantity: number }>;
  totalAmount: number;
  status: string;
  placedAt: string;
}

export async function getRecentOrderHistory(userId: string): Promise<PastOrderSummary[]> {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: { restaurant: true },
    orderBy: { createdAt: "desc" },
    take: config.geniePastOrdersForPersonalization,
  });

  return orders.map((o) => {
    const items = (o.itemsJson as unknown as Array<{ name: string; quantity: number }>) ?? [];
    return {
      orderId: o.id,
      restaurantName: o.restaurant.name,
      restaurantExternalId: o.restaurant.externalId,
      items: items.map((i) => ({ name: i.name, quantity: i.quantity })),
      totalAmount: Number(o.totalAmount),
      status: o.status,
      placedAt: o.createdAt.toISOString(),
    };
  });
}

/** Renders the order history into a short, labeled block for the system prompt — never
 * fabricated, always exactly what was read from the DB (or explicitly "no past orders"). */
export function formatOrderHistoryForPrompt(history: PastOrderSummary[]): string {
  if (history.length === 0) {
    return "The user has no past orders yet — do not reference a 'usual' order.";
  }
  const lines = history.map((o, i) => {
    const itemList = o.items.map((it) => `${it.quantity}x ${it.name}`).join(", ");
    return `${i + 1}. ${o.restaurantName} (${o.restaurantExternalId}) — ${itemList} — ₹${o.totalAmount} — ${o.status} — ${o.placedAt}`;
  });
  return (
    `The user's ${history.length} most recent past order(s), most recent first (real data ` +
    `from the database — use it to personalize suggestions, e.g. offering their usual dish, ` +
    `but always verify the dish/restaurant is still available via get_menu/search_restaurants ` +
    `before suggesting it as orderable):\n` +
    lines.join("\n")
  );
}
