/**
 * Commerce service layer — the single implementation of every cart/order business
 * WORKFLOW. All safety/compliance RULES (allergens, diet, high-value confirmation, closed
 * restaurants, injection sanitization) live exclusively in ./guardrails.ts — this module
 * calls through to them rather than re-implementing any check inline. Both the REST routes
 * (apps/api/src/routes) and the MCP tools (apps/api/src/mcp) call into these functions.
 * Never re-implement guardrail logic at the route or tool layer.
 */
import { randomUUID } from "node:crypto";
import { Prisma, VegType } from "@twiggy-genie/db";
import { prisma } from "./prisma";
import { config } from "./config";
import { calculateEtaMinutes } from "./eta";
import { cityCenter } from "./geography";
import { startOrderLifecycle, stopOrderLifecycle, getOrderTimeline } from "./orderLifecycle";
import {
  GuardrailViolation,
  assertDishIsSafeForUser,
  assertRestaurantIsOpen,
  assertHighValueAckIfRequired,
  requiresHighValueAck,
} from "../guardrails";

export class CommerceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly httpStatus: number = 400,
    public readonly detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "CommerceError";
  }
}

/** Converts a GuardrailViolation into the route/tool-facing CommerceError shape, preserving
 * the structured { blocked, reason, ...detail } payload so every caller sees the exact
 * contract the guardrail engine defines. */
function fromGuardrailViolation(err: GuardrailViolation): CommerceError {
  return new CommerceError(err.reason, err.reason, err.httpStatus, err.toJSON());
}

// ---------------------------------------------------------------------------
// Restaurants & menu
// ---------------------------------------------------------------------------

export interface ListRestaurantsFilters {
  city?: string;
  cuisine?: string;
  minRating?: number;
  maxEtaMinutes?: number;
  vegOnly?: boolean;
  openOnly?: boolean;
  search?: string;
  /** City to compute a travel-time proxy ETA from, for maxEtaMinutes filtering & display. */
  etaFromCity?: string;
}

/**
 * Lists restaurants with every filter dynamically applied against the database — nothing
 * here is a static list. ETA is computed per-restaurant from real lat/lng + the real
 * AVG_DELIVERY_SPEED_KMPH config, not a canned number.
 */
export async function listRestaurants(filters: ListRestaurantsFilters) {
  const vegFilter = filters.vegOnly
    ? { dishes: { some: { vegType: VegType.veg } } }
    : {};

  const restaurants = await prisma.restaurant.findMany({
    where: {
      ...(filters.city ? { city: filters.city } : {}),
      ...(filters.cuisine ? { cuisine: filters.cuisine } : {}),
      ...(filters.openOnly ? { isOpen: true } : {}),
      ...(filters.minRating !== undefined ? { rating: { gte: filters.minRating } } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: Prisma.QueryMode.insensitive } },
              { cuisine: { contains: filters.search, mode: Prisma.QueryMode.insensitive } },
            ],
          }
        : {}),
      ...vegFilter,
    },
    include: { dishes: { select: { prepMinutes: true }, orderBy: { prepMinutes: "asc" }, take: 1 } },
    orderBy: { rating: "desc" },
  });

  const originCity = filters.etaFromCity ?? filters.city;
  const origin = originCity ? cityCenter(originCity) : null;

  const withEta = restaurants.map((r) => {
    const baselinePrep = r.dishes[0]?.prepMinutes ?? 15;
    const { etaMinutes } = calculateEtaMinutes(
      baselinePrep,
      { lat: Number(r.lat), lng: Number(r.lng) },
      origin
    );
    const { dishes: _omit, ...rest } = r;
    return { ...rest, etaMinutes };
  });

  return filters.maxEtaMinutes !== undefined
    ? withEta.filter((r) => r.etaMinutes <= filters.maxEtaMinutes!)
    : withEta;
}

export async function getRestaurantByExternalId(externalId: string) {
  const restaurant = await prisma.restaurant.findUnique({ where: { externalId } });
  if (!restaurant) {
    throw new CommerceError(`Restaurant ${externalId} not found`, "RESTAURANT_NOT_FOUND", 404);
  }
  return restaurant;
}

export interface MenuFilters {
  vegType?: "veg" | "egg" | "nonveg";
  jainFriendly?: boolean;
  maxPrice?: number;
  maxSpice?: number;
  minSpice?: number;
  excludeAllergens?: string[];
}

export async function getMenu(restaurantExternalId: string, filters: MenuFilters = {}) {
  const restaurant = await getRestaurantByExternalId(restaurantExternalId);

  const dishes = await prisma.dish.findMany({
    where: {
      restaurantId: restaurant.id,
      ...(filters.vegType ? { vegType: filters.vegType as VegType } : {}),
      ...(filters.jainFriendly !== undefined ? { jainFriendly: filters.jainFriendly } : {}),
      ...(filters.maxPrice !== undefined ? { price: { lte: filters.maxPrice } } : {}),
      ...(filters.minSpice !== undefined ? { spiceLevel: { gte: filters.minSpice } } : {}),
      ...(filters.maxSpice !== undefined ? { spiceLevel: { lte: filters.maxSpice } } : {}),
      ...(filters.excludeAllergens && filters.excludeAllergens.length > 0
        ? { NOT: { allergens: { hasSome: filters.excludeAllergens } } }
        : {}),
    },
    orderBy: { name: "asc" },
  });

  return { restaurant, dishes };
}

export async function searchDishes(filters: {
  city?: string;
  dietSafeFor?: { diet: string; allergens: string[] };
  maxPrice?: number;
  minSpice?: number;
  maxSpice?: number;
  query?: string;
}) {
  const dishes = await prisma.dish.findMany({
    where: {
      ...(filters.maxPrice !== undefined ? { price: { lte: filters.maxPrice } } : {}),
      ...(filters.minSpice !== undefined ? { spiceLevel: { gte: filters.minSpice } } : {}),
      ...(filters.maxSpice !== undefined ? { spiceLevel: { lte: filters.maxSpice } } : {}),
      ...(filters.query
        ? { name: { contains: filters.query, mode: Prisma.QueryMode.insensitive } }
        : {}),
      restaurant: {
        isOpen: true,
        ...(filters.city ? { city: filters.city } : {}),
      },
    },
    include: { restaurant: true },
    orderBy: { rating: "desc" },
    take: 100,
  });

  if (!filters.dietSafeFor) return dishes;

  const { diet, allergens } = filters.dietSafeFor;
  return dishes.filter((d) => {
    try {
      assertDishIsSafeForUser({
        diet,
        userAllergens: allergens,
        dish: { vegType: d.vegType, jainFriendly: d.jainFriendly, allergens: d.allergens },
      });
      return true;
    } catch {
      return false;
    }
  });
}

// ---------------------------------------------------------------------------
// Cart — strictly scoped to one user AND one restaurant at a time
// ---------------------------------------------------------------------------

export async function getActiveCart(userId: string) {
  return prisma.cart.findFirst({
    where: { userId },
    include: { items: { include: { dish: true } }, restaurant: true },
    orderBy: { updatedAt: "desc" },
  });
}

export async function addToCart(
  userId: string,
  dishExternalId: string,
  quantity: number
) {
  if (quantity <= 0) {
    throw new CommerceError("quantity must be a positive integer", "INVALID_QUANTITY");
  }

  const dish = await prisma.dish.findUnique({
    where: { externalId: dishExternalId },
    include: { restaurant: true },
  });
  if (!dish) {
    throw new CommerceError(`Dish ${dishExternalId} not found`, "DISH_NOT_FOUND", 404);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new CommerceError("User not found", "USER_NOT_FOUND", 404);

  try {
    // Guardrail #4: closed restaurant block
    assertRestaurantIsOpen(dish.restaurant);
    // Guardrails #1 + #2: allergen block + diet enforcement
    assertDishIsSafeForUser({
      diet: user.diet,
      userAllergens: user.allergens,
      dish: { vegType: dish.vegType, jainFriendly: dish.jainFriendly, allergens: dish.allergens },
    });
  } catch (err) {
    if (err instanceof GuardrailViolation) throw fromGuardrailViolation(err);
    throw err;
  }

  // Single-restaurant cart enforcement: if the user has an existing cart for a
  // DIFFERENT restaurant, it must be explicitly cleared first.
  const existingCart = await prisma.cart.findFirst({ where: { userId } });
  if (existingCart && existingCart.restaurantId !== dish.restaurantId) {
    throw new CommerceError(
      "Your cart already has items from a different restaurant. Clear your cart before " +
        "adding items from a new restaurant.",
      "CART_RESTAURANT_CONFLICT"
    );
  }

  const cart = await prisma.cart.upsert({
    where: { userId_restaurantId: { userId, restaurantId: dish.restaurantId } },
    create: { userId, restaurantId: dish.restaurantId },
    update: {},
  });

  const existingItem = await prisma.cartItem.findUnique({
    where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
  });

  if (existingItem) {
    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: existingItem.quantity + quantity },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        dishId: dish.id,
        quantity,
        unitPrice: dish.price,
      },
    });
  }

  return getActiveCart(userId);
}

/**
 * Updates the quantity of an existing cart item (identified by its CartItem row id, as
 * exposed in GET /api/cart). Setting quantity to 0 removes the item (and the cart, if it
 * was the last item) rather than leaving a zero-quantity row.
 */
export async function updateCartItemQuantity(
  userId: string,
  cartItemId: string,
  quantity: number
) {
  if (quantity < 0 || !Number.isInteger(quantity)) {
    throw new CommerceError("quantity must be a non-negative integer", "INVALID_QUANTITY");
  }

  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: { include: { restaurant: true } } },
  });
  if (!item || item.cart.userId !== userId) {
    throw new CommerceError("Cart item not found", "CART_ITEM_NOT_FOUND", 404);
  }

  if (quantity > 0) {
    // Guardrail #4: block quantity increases against a cart whose restaurant closed since
    // the item was added.
    try {
      assertRestaurantIsOpen(item.cart.restaurant);
    } catch (err) {
      if (err instanceof GuardrailViolation) throw fromGuardrailViolation(err);
      throw err;
    }
  }

  if (quantity === 0) {
    await prisma.cartItem.delete({ where: { id: cartItemId } });
  } else {
    await prisma.cartItem.update({ where: { id: cartItemId }, data: { quantity } });
  }

  const remaining = await prisma.cartItem.count({ where: { cartId: item.cartId } });
  if (remaining === 0) {
    await prisma.cart.delete({ where: { id: item.cartId } }).catch(() => null);
  }

  return getActiveCart(userId);
}

/** Removes a cart item by its CartItem row id. */
export async function removeCartItemById(userId: string, cartItemId: string) {
  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: true },
  });
  if (!item || item.cart.userId !== userId) {
    throw new CommerceError("Cart item not found", "CART_ITEM_NOT_FOUND", 404);
  }

  await prisma.cartItem.delete({ where: { id: cartItemId } });

  const remaining = await prisma.cartItem.count({ where: { cartId: item.cartId } });
  if (remaining === 0) {
    await prisma.cart.delete({ where: { id: item.cartId } }).catch(() => null);
  }

  return getActiveCart(userId);
}

export async function removeFromCart(userId: string, dishExternalId: string) {
  const dish = await prisma.dish.findUnique({ where: { externalId: dishExternalId } });
  if (!dish) throw new CommerceError(`Dish ${dishExternalId} not found`, "DISH_NOT_FOUND", 404);

  const cart = await prisma.cart.findFirst({ where: { userId, restaurantId: dish.restaurantId } });
  if (!cart) return getActiveCart(userId);

  await prisma.cartItem
    .delete({ where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } } })
    .catch(() => null);

  const remaining = await prisma.cartItem.count({ where: { cartId: cart.id } });
  if (remaining === 0) {
    await prisma.cart.delete({ where: { id: cart.id } }).catch(() => null);
  }

  return getActiveCart(userId);
}

export interface CartView {
  restaurantId: string | null;
  restaurantName: string | null;
  isOpen: boolean | null;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  taxes: number;
  taxRatePercent: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number | null;
  dietaryConstraints: { diet: string; allergens: string[] };
}

/**
 * view_cart: the user-facing cart summary, including taxes (computed from the configured
 * TAX_RATE_PERCENT against the subtotal — never a hardcoded/mocked figure) and the user's
 * OWN active dietary constraints (diet + allergens), so a caller can see at a glance what
 * restrictions were already enforced against every item in the cart.
 */
export async function viewCart(userId: string): Promise<CartView> {
  const [cart, user] = await Promise.all([
    getActiveCart(userId),
    prisma.user.findUnique({ where: { id: userId } }),
  ]);
  if (!user) throw new CommerceError("User not found", "USER_NOT_FOUND", 404);

  const dietaryConstraints = { diet: user.diet, allergens: user.allergens };

  if (!cart) {
    return {
      restaurantId: null,
      restaurantName: null,
      isOpen: null,
      items: [],
      subtotal: 0,
      taxes: 0,
      taxRatePercent: config.taxRatePercent,
      deliveryFee: 0,
      total: 0,
      etaMinutes: null,
      dietaryConstraints,
    };
  }

  const subtotal = computeCartTotal(cart.items);
  const taxes = Math.round(subtotal * (config.taxRatePercent / 100) * 100) / 100;
  const deliveryFee = Number(cart.restaurant.deliveryFee);
  const total = subtotal + taxes + deliveryFee;

  const origin = cityCenter(user.city);
  const maxPrep = Math.max(...cart.items.map((i) => i.dish.prepMinutes), 0);
  const { etaMinutes } = calculateEtaMinutes(
    maxPrep,
    { lat: Number(cart.restaurant.lat), lng: Number(cart.restaurant.lng) },
    origin
  );

  return {
    restaurantId: cart.restaurant.externalId,
    restaurantName: cart.restaurant.name,
    isOpen: cart.restaurant.isOpen,
    items: cart.items.map((item) => ({
      dishId: item.dish.externalId,
      name: item.dish.name,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.unitPrice) * item.quantity,
    })),
    subtotal,
    taxes,
    taxRatePercent: config.taxRatePercent,
    deliveryFee,
    total,
    etaMinutes,
    dietaryConstraints,
  };
}

export async function clearCart(userId: string) {
  const cart = await prisma.cart.findFirst({ where: { userId } });
  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.delete({ where: { id: cart.id } });
  }
  return null;
}

/** Cart items' unitPrice is a plain `number` on MongoDB (Prisma's Mongo connector has no
 * Decimal type — every money field in schema.prisma is Float) so no Number() coercion is
 * needed here, unlike the original Postgres/Decimal version of this function. */
function computeCartTotal(items: { quantity: number; unitPrice: number }[]) {
  return items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
}

// ---------------------------------------------------------------------------
// Order preview/confirmation — Guardrail #3 (High-Value Confirmation Gate)
// ---------------------------------------------------------------------------

export interface OrderPreview {
  confirmationId: string;
  totalAmount: number;
  requiresHighValueAck: boolean;
  expiresAt: Date;
  cartSnapshot: Record<string, unknown>;
}

/**
 * preview_order: computes the cart total and, per the High-Value Confirmation Gate, sets
 * requires_high_value_ack: true whenever the total exceeds the configured threshold
 * (> ₹2,000 by default). Also re-validates guardrails #1/#2/#4 against the CURRENT state of
 * every cart item (diet/allergens/open-status can't have silently drifted since items were
 * added) before issuing a confirmation.
 *
 * `ttlMinutes` overrides config.orderConfirmationTtlMinutes when provided — used by the MCP
 * preview_order tool, whose contract fixes the confirmation TTL at exactly 5 minutes.
 */
export async function previewOrder(userId: string, ttlMinutes?: number): Promise<OrderPreview> {
  const cart = await getActiveCart(userId);
  if (!cart || cart.items.length === 0) {
    throw new CommerceError("Cart is empty — nothing to confirm", "EMPTY_CART");
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new CommerceError("User not found", "USER_NOT_FOUND", 404);

  try {
    assertRestaurantIsOpen(cart.restaurant);
    for (const item of cart.items) {
      assertDishIsSafeForUser({
        diet: user.diet,
        userAllergens: user.allergens,
        dish: {
          vegType: item.dish.vegType,
          jainFriendly: item.dish.jainFriendly,
          allergens: item.dish.allergens,
        },
      });
    }
  } catch (err) {
    if (err instanceof GuardrailViolation) throw fromGuardrailViolation(err);
    throw err;
  }

  const totalAmount = computeCartTotal(cart.items) + Number(cart.restaurant.deliveryFee);
  const highValueAck = requiresHighValueAck(totalAmount);

  const confirmationId = `CONF-${randomUUID()}`;
  const expiresAt = new Date(Date.now() + (ttlMinutes ?? config.orderConfirmationTtlMinutes) * 60_000);

  const cartSnapshot = {
    restaurantId: cart.restaurant.externalId,
    restaurantName: cart.restaurant.name,
    items: cart.items.map((item) => ({
      dishId: item.dish.externalId,
      name: item.dish.name,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    })),
    deliveryFee: Number(cart.restaurant.deliveryFee),
    totalAmount,
  };

  const confirmation = await prisma.orderConfirmation.create({
    data: {
      confirmationId,
      userId,
      cartSnapshot,
      totalAmount,
      requiresHighValueAck: highValueAck,
      expiresAt,
    },
  });

  return {
    confirmationId: confirmation.confirmationId,
    totalAmount: Number(confirmation.totalAmount),
    requiresHighValueAck: confirmation.requiresHighValueAck,
    expiresAt: confirmation.expiresAt,
    cartSnapshot: confirmation.cartSnapshot as Record<string, unknown>,
  };
}

/** Back-compat alias — existing callers use this name for the same operation. */
export const requestOrderConfirmation = previewOrder;

/**
 * place_order: places an order from a valid, unexpired, unused OrderConfirmation.
 *
 * Guardrail #3 is enforced here independently of preview_order's own flag: even if a
 * caller skips preview_order, or an intervening cart-total recompute changes the picture,
 * place_order re-checks requiresHighValueAck(totalAmount) against the CONFIRMATION's own
 * stored total and requires highValueConfirmed: true before succeeding.
 *
 * Guardrail #4 (closed restaurant block) is re-checked against the restaurant's CURRENT
 * is_open state, not just its state at preview time.
 *
 * On success, starts the background PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY ->
 * DELIVERED lifecycle simulator, whose transitions are pushed live to
 * GET /api/orders/:id/stream.
 */
export async function placeOrderFromConfirmation(
  userId: string,
  confirmationId: string,
  highValueConfirmed: boolean
) {
  const confirmation = await prisma.orderConfirmation.findUnique({
    where: { confirmationId },
  });

  if (!confirmation || confirmation.userId !== userId) {
    throw new CommerceError("Order confirmation not found", "CONFIRMATION_NOT_FOUND", 404);
  }
  if (confirmation.used) {
    throw new CommerceError("This order confirmation has already been used", "CONFIRMATION_USED");
  }
  if (confirmation.expiresAt.getTime() < Date.now()) {
    throw new CommerceError("This order confirmation has expired — please confirm again", "CONFIRMATION_EXPIRED");
  }

  try {
    assertHighValueAckIfRequired(Number(confirmation.totalAmount), highValueConfirmed);
  } catch (err) {
    if (err instanceof GuardrailViolation) throw fromGuardrailViolation(err);
    throw err;
  }

  const snapshot = confirmation.cartSnapshot as unknown as {
    restaurantId: string;
    items: { dishId: string; name: string; quantity: number; unitPrice: number }[];
    deliveryFee: number;
    totalAmount: number;
  };

  const restaurant = await getRestaurantByExternalId(snapshot.restaurantId);
  try {
    assertRestaurantIsOpen(restaurant);
  } catch (err) {
    if (err instanceof GuardrailViolation) throw fromGuardrailViolation(err);
    throw err;
  }

  // ETA: sum of max prep time across items (kitchen works in parallel, not sequentially)
  // plus travel time, using the user's city center as an origin proxy when available.
  const dishExternalIds = snapshot.items.map((i) => i.dishId);
  const dishRows = await prisma.dish.findMany({ where: { externalId: { in: dishExternalIds } } });
  const maxPrep = Math.max(...dishRows.map((d) => d.prepMinutes), 0);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const origin = user ? cityCenter(user.city) : null;

  const { etaMinutes } = calculateEtaMinutes(
    maxPrep,
    { lat: Number(restaurant.lat), lng: Number(restaurant.lng) },
    origin
  );

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        userId,
        restaurantId: restaurant.id,
        itemsJson: snapshot.items,
        totalAmount: snapshot.totalAmount,
        status: "PLACED",
        etaMinutes,
      },
    });

    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: { used: true },
    });

    await tx.cart.deleteMany({ where: { userId, restaurantId: restaurant.id } });

    return created;
  });

  await startOrderLifecycle(order.id, etaMinutes);

  return order;
}

export async function getOrder(userId: string, orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { restaurant: true } });
  if (!order || order.userId !== userId) {
    throw new CommerceError("Order not found", "ORDER_NOT_FOUND", 404);
  }
  return order;
}

/**
 * cancel_order: allowed only while the order is still in PLACED or ACCEPTED status — once
 * a restaurant has started PREPARING, cancellation is no longer offered. Stops the
 * background lifecycle timer and records a CANCELLED timeline event.
 */
export async function cancelOrder(userId: string, orderId: string) {
  const order = await getOrder(userId, orderId);

  const cancellableStatuses = ["PLACED", "ACCEPTED"];
  if (!cancellableStatuses.includes(order.status)) {
    throw new CommerceError(
      `Order cannot be cancelled while in status ${order.status}. Cancellation is only ` +
        `allowed in PLACED or ACCEPTED status.`,
      "ORDER_NOT_CANCELLABLE",
      400,
      {
        blocked: true,
        reason: "ORDER_NOT_CANCELLABLE",
        current_status: order.status,
        cancellable_statuses: cancellableStatuses,
      }
    );
  }

  stopOrderLifecycle(order.id);

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "CANCELLED" },
  });
  await prisma.orderStatusEvent.create({
    data: { orderId: order.id, status: "CANCELLED" },
  });

  return updated;
}

/** Returns an order plus its full status timeline, oldest first, for track_order. */
export async function getOrderWithTimeline(userId: string, orderId: string) {
  const order = await getOrder(userId, orderId);
  const timeline = await getOrderTimeline(order.id);
  return { order, timeline };
}

export async function listOrders(userId: string) {
  return prisma.order.findMany({
    where: { userId },
    include: { restaurant: true },
    orderBy: { createdAt: "desc" },
  });
}
