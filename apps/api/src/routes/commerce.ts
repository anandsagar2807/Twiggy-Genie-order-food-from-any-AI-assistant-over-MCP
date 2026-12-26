import { Router } from "express";
import { z } from "zod";
import { AuthedRequest, requireAuth } from "../middleware/auth";
import * as commerce from "../lib/commerceService";
import { prisma } from "../lib/prisma";
import { orderLifecycleBus, orderEventName } from "../lib/orderLifecycle";

export const commerceRouter = Router();
commerceRouter.use(requireAuth);

// ---------------------------------------------------------------------------
// Restaurants
// ---------------------------------------------------------------------------

const listRestaurantsSchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  max_eta: z.coerce.number().positive().optional(),
  veg_only: z.coerce.boolean().optional(),
  open_only: z.coerce.boolean().optional(),
  search: z.string().optional(),
});

commerceRouter.get("/restaurants", async (req: AuthedRequest, res, next) => {
  try {
    const query = listRestaurantsSchema.parse(req.query);

    // ETA is computed from the authenticated user's own city when no explicit city filter
    // is given, so "max_eta" reflects a real travel-time proxy, never a placeholder.
    const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });

    const restaurants = await commerce.listRestaurants({
      city: query.city,
      cuisine: query.cuisine,
      minRating: query.min_rating,
      maxEtaMinutes: query.max_eta,
      vegOnly: query.veg_only,
      openOnly: query.open_only,
      search: query.search,
      etaFromCity: query.city ?? user?.city,
    });
    res.json({ restaurants });
  } catch (err) {
    next(err);
  }
});

commerceRouter.get("/restaurants/:externalId", async (req, res, next) => {
  try {
    const restaurant = await commerce.getRestaurantByExternalId(req.params.externalId);
    res.json({ restaurant });
  } catch (err) {
    next(err);
  }
});

const menuFiltersSchema = z.object({
  veg_type: z.enum(["veg", "egg", "nonveg"]).optional(),
  jain_friendly: z.coerce.boolean().optional(),
  max_price: z.coerce.number().positive().optional(),
  max_spice: z.coerce.number().min(0).max(5).optional(),
  min_spice: z.coerce.number().min(0).max(5).optional(),
  exclude_allergens: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined)),
});

commerceRouter.get("/restaurants/:externalId/menu", async (req, res, next) => {
  try {
    const query = menuFiltersSchema.parse(req.query);
    const menu = await commerce.getMenu(req.params.externalId, {
      vegType: query.veg_type,
      jainFriendly: query.jain_friendly,
      maxPrice: query.max_price,
      maxSpice: query.max_spice,
      minSpice: query.min_spice,
      excludeAllergens: query.exclude_allergens,
    });
    res.json(menu);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Dish search (cross-restaurant)
// ---------------------------------------------------------------------------

const searchSchema = z.object({
  city: z.string().optional(),
  maxPrice: z.coerce.number().optional(),
  minSpice: z.coerce.number().min(0).max(5).optional(),
  maxSpice: z.coerce.number().min(0).max(5).optional(),
  q: z.string().optional(),
  dietSafe: z.coerce.boolean().optional(),
});

commerceRouter.get("/dishes/search", async (req: AuthedRequest, res, next) => {
  try {
    const query = searchSchema.parse(req.query);
    const dietSafeFor =
      query.dietSafe && req.auth
        ? await (async () => {
            const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
            return user ? { diet: user.diet, allergens: user.allergens } : undefined;
          })()
        : undefined;

    const dishes = await commerce.searchDishes({
      city: query.city,
      maxPrice: query.maxPrice,
      minSpice: query.minSpice,
      maxSpice: query.maxSpice,
      query: query.q,
      dietSafeFor,
    });
    res.json({ dishes });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Cart — strictly scoped to the authenticated user (req.auth.sub), never a client-supplied
// user id. Every route below only ever reads/writes rows owned by that user.
// ---------------------------------------------------------------------------

commerceRouter.get("/cart", async (req: AuthedRequest, res, next) => {
  try {
    const cart = await commerce.getActiveCart(req.auth!.sub);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

const addToCartSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().positive().default(1),
});

commerceRouter.post("/cart/items", async (req: AuthedRequest, res, next) => {
  try {
    const body = addToCartSchema.parse(req.body);
    const cart = await commerce.addToCart(req.auth!.sub, body.dishId, body.quantity);
    res.status(201).json({ cart });
  } catch (err) {
    next(err);
  }
});

const patchCartItemSchema = z.object({
  quantity: z.number().int().min(0),
});

commerceRouter.patch("/cart/items/:id", async (req: AuthedRequest, res, next) => {
  try {
    const body = patchCartItemSchema.parse(req.body);
    const cart = await commerce.updateCartItemQuantity(req.auth!.sub, req.params.id, body.quantity);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

commerceRouter.delete("/cart/items/:id", async (req: AuthedRequest, res, next) => {
  try {
    const cart = await commerce.removeCartItemById(req.auth!.sub, req.params.id);
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

commerceRouter.delete("/cart", async (req: AuthedRequest, res, next) => {
  try {
    await commerce.clearCart(req.auth!.sub);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Order preview + placement — Guardrail #3 (High-Value Confirmation Gate)
// ---------------------------------------------------------------------------

// POST /api/orders/preview — mirrors the preview_order MCP tool. Response sets
// requires_high_value_ack: true whenever the cart total exceeds the configured
// high-value threshold (> ₹2,000 by default).
commerceRouter.post("/orders/preview", async (req: AuthedRequest, res, next) => {
  try {
    const preview = await commerce.previewOrder(req.auth!.sub);
    res.status(201).json({
      confirmation_id: preview.confirmationId,
      total_amount: preview.totalAmount,
      requires_high_value_ack: preview.requiresHighValueAck,
      expires_at: preview.expiresAt,
      cart_snapshot: preview.cartSnapshot,
    });
  } catch (err) {
    next(err);
  }
});

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  high_value_confirmed: z.boolean().default(false),
});

// POST /api/orders — place_order. Requires high_value_confirmed: true when the
// confirmation's stored total is above the high-value threshold (Guardrail #3,
// re-checked independently of whatever the preview step returned).
commerceRouter.post("/orders", async (req: AuthedRequest, res, next) => {
  try {
    const body = placeOrderSchema.parse(req.body);
    const order = await commerce.placeOrderFromConfirmation(
      req.auth!.sub,
      body.confirmation_id,
      body.high_value_confirmed
    );
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

commerceRouter.get("/orders", async (req: AuthedRequest, res, next) => {
  try {
    const orders = await commerce.listOrders(req.auth!.sub);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

commerceRouter.get("/orders/:id", async (req: AuthedRequest, res, next) => {
  try {
    const order = await commerce.getOrder(req.auth!.sub, req.params.id);
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/cancel — mirrors the cancel_order MCP tool. Allowed only while the
// order is in PLACED or ACCEPTED status.
commerceRouter.post("/orders/:id/cancel", async (req: AuthedRequest, res, next) => {
  try {
    const order = await commerce.cancelOrder(req.auth!.sub, req.params.id);
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// SSE — live order status stream. Pushes a message every time the order lifecycle
// simulator (lib/orderLifecycle.ts) advances this order's real DB status, plus an initial
// snapshot on connect so the client never has to guess the current state.
// ---------------------------------------------------------------------------

commerceRouter.get("/orders/:id/stream", async (req: AuthedRequest, res, next) => {
  try {
    const order = await commerce.getOrder(req.auth!.sub, req.params.id);

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    const send = (data: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    send({ orderId: order.id, status: order.status, updatedAt: order.updatedAt });

    const listener = (payload: { orderId: string; status: string; updatedAt: Date }) => {
      send(payload);
      if (payload.status === "DELIVERED" || payload.status === "CANCELLED") {
        cleanup();
      }
    };

    const eventName = orderEventName(order.id);
    orderLifecycleBus.on(eventName, listener);

    const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 15_000);

    function cleanup() {
      clearInterval(heartbeat);
      orderLifecycleBus.off(eventName, listener);
      res.end();
    }

    req.on("close", cleanup);
  } catch (err) {
    next(err);
  }
});
