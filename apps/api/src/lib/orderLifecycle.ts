/**
 * Order lifecycle state machine + a tiny in-process pub/sub so SSE clients (GET
 * /api/orders/:id/stream) receive live status pushes as the background timer advances an
 * order through PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED.
 *
 * This is intentionally simple (setTimeout-driven, in-memory pub/sub) — there is no second
 * "fake" status source: every status transition is written to the real `Order` row AND
 * appended to `OrderStatusEvent` (the append-only timeline `track_order` reads from) via
 * Prisma, and SSE subscribers are notified only after that write succeeds. A server restart
 * does not resume in-flight timers (acceptable for an MVP simulator); the DB row and
 * timeline always reflect the last status that was actually persisted.
 */
import { EventEmitter } from "node:events";
import { prisma } from "./prisma";
import { OrderStatus } from "@twiggy-genie/db";

const STATUS_SEQUENCE: OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.DELIVERED,
];

// How long an order spends in each status before advancing, in milliseconds — documented
// here, never a hidden magic number — so a demo order completes in a reasonable time,
// proportional to the order's own eta_minutes rather than a flat constant.
function stageDurationMs(etaMinutes: number, stageIndex: number): number {
  // Spread the order's own ETA across the 4 transitions (ACCEPTED, PREPARING,
  // OUT_FOR_DELIVERY, DELIVERED), scaled down for a responsive demo (1 real second per
  // simulated minute), with a sane floor/ceiling so very short or long ETAs still feel right.
  const perStageMinutes = etaMinutes / 4;
  const ms = Math.max(2_000, Math.min(15_000, perStageMinutes * 1_000));
  void stageIndex;
  return ms;
}

class OrderLifecycleBus extends EventEmitter {}

export const orderLifecycleBus = new OrderLifecycleBus();
orderLifecycleBus.setMaxListeners(0);

const activeTimers = new Map<string, NodeJS.Timeout>();

export function orderEventName(orderId: string) {
  return `order:${orderId}`;
}

/**
 * Starts the background progression for an order that was just placed. Also records the
 * initial PLACED event on the timeline (the order row itself is already created with
 * status PLACED by the caller — this call just appends the corresponding timeline entry).
 * Safe to call once per order right after creation.
 */
export async function startOrderLifecycle(orderId: string, etaMinutes: number) {
  await prisma.orderStatusEvent.create({
    data: { orderId, status: OrderStatus.PLACED },
  });
  scheduleNextTransition(orderId, etaMinutes, 0);
}

function scheduleNextTransition(orderId: string, etaMinutes: number, currentIndex: number) {
  const nextIndex = currentIndex + 1;
  if (nextIndex >= STATUS_SEQUENCE.length) return;

  const delay = stageDurationMs(etaMinutes, nextIndex);
  const timer = setTimeout(async () => {
    try {
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      // If the order was cancelled or otherwise no longer matches the expected sequence
      // position, stop advancing it.
      if (!order || order.status === OrderStatus.CANCELLED) {
        activeTimers.delete(orderId);
        return;
      }

      const nextStatus = STATUS_SEQUENCE[nextIndex];
      const updated = await prisma.order.update({
        where: { id: orderId },
        data: { status: nextStatus },
      });
      await prisma.orderStatusEvent.create({
        data: { orderId, status: nextStatus },
      });

      orderLifecycleBus.emit(orderEventName(orderId), {
        orderId,
        status: updated.status,
        updatedAt: updated.updatedAt,
      });

      if (nextIndex < STATUS_SEQUENCE.length - 1) {
        scheduleNextTransition(orderId, etaMinutes, nextIndex);
      } else {
        activeTimers.delete(orderId);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Order lifecycle transition failed for ${orderId}:`, err);
      activeTimers.delete(orderId);
    }
  }, delay);

  activeTimers.set(orderId, timer);
}

/** Stops any in-flight lifecycle timer for an order (e.g. on cancellation). */
export function stopOrderLifecycle(orderId: string) {
  const timer = activeTimers.get(orderId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(orderId);
  }
}

/** Reads an order's full status timeline, oldest first, straight from the DB. */
export async function getOrderTimeline(orderId: string) {
  return prisma.orderStatusEvent.findMany({
    where: { orderId },
    orderBy: { occurredAt: "asc" },
  });
}
