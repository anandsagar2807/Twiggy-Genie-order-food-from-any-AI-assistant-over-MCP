/**
 * Thin typed fetch client for the Commerce API. NOTHING in this file or anywhere else in
 * apps/web contains a hardcoded restaurant/dish list — every piece of commerce data the UI
 * renders comes from one of these calls, live, against apps/api.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export interface Restaurant {
  id: string;
  externalId: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  lat: number;
  lng: number;
  isOpen: boolean;
  description: string;
  deliveryFee: number;
  priceBand?: number | null;
}

export interface Dish {
  id: string;
  externalId: string;
  restaurantId: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
}

export interface CartItem {
  dishId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Cart {
  id: string;
  restaurant: Restaurant;
  items: (CartItem & { dish: Dish })[];
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("tg_token");
  } catch {
    // Some browser contexts (privacy mode, sandboxed iframes, certain automated test
    // profiles) make `window.localStorage` itself throw on access rather than simply
    // being absent \u2014 treat that exactly like "no token" instead of crashing the caller.
    return null;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let body: { message?: string; blocked?: boolean; reason?: string; [key: string]: unknown } = {};
    try {
      body = await res.json();
    } catch {
      body = { message: res.statusText };
    }
    const friendly = body.message ?? body.reason ?? `Request to ${path} failed with ${res.status}`;
    const err: Error & {
      status?: number;
      blocked?: boolean;
      reason?: string;
      detail?: Record<string, unknown>;
    } = new Error(friendly);
    err.status = res.status;
    err.blocked = body.blocked;
    err.reason = body.reason;
    err.detail = body;
    throw err;
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  // Restaurants — always live from the DB via the Commerce API.
  listRestaurants: (filters?: { city?: string; cuisine?: string; isOpen?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.city) params.set("city", filters.city);
    if (filters?.cuisine) params.set("cuisine", filters.cuisine);
    if (filters?.isOpen !== undefined) params.set("isOpen", String(filters.isOpen));
    const qs = params.toString();
    return request<{ restaurants: Restaurant[] }>(`/api/restaurants${qs ? `?${qs}` : ""}`);
  },

  getMenu: (restaurantExternalId: string) =>
    request<{ restaurant: Restaurant; dishes: Dish[] }>(`/api/restaurants/${restaurantExternalId}/menu`),

  searchDishes: (filters: {
    city?: string;
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
    q?: string;
    dietSafe?: boolean;
  }) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined) params.set(k, String(v));
    });
    return request<{ dishes: (Dish & { restaurant: Restaurant })[] }>(
      `/api/dishes/search?${params.toString()}`
    );
  },

  // Cart
  getCart: () => request<{ cart: Cart | null }>(`/api/cart`),
  addToCart: (dishId: string, quantity = 1) =>
    request<{ cart: Cart }>(`/api/cart/items`, {
      method: "POST",
      body: JSON.stringify({ dishId, quantity }),
    }),
  removeFromCart: (dishId: string) =>
    request<{ cart: Cart | null }>(`/api/cart/items/${dishId}`, { method: "DELETE" }),
  clearCart: () => request<void>(`/api/cart`, { method: "DELETE" }),

  // Order preview + placement (Guardrail #3: High-Value Confirmation Gate)
  requestOrderConfirmation: () =>
    request<{
      confirmation_id: string;
      total_amount: number;
      requires_high_value_ack: boolean;
      expires_at: string;
    }>(`/api/orders/preview`, { method: "POST" }),
  placeOrder: (confirmationId: string, highValueConfirmed = false) =>
    request<{ order: { id: string; status: string; totalAmount: number; etaMinutes: number } }>(
      `/api/orders`,
      {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: confirmationId,
          high_value_confirmed: highValueConfirmed,
        }),
      }
    ),
  listOrders: () =>
    request<{
      orders: Array<{
        id: string;
        status: string;
        totalAmount: number;
        etaMinutes: number;
        createdAt: string;
        restaurant: Restaurant;
      }>;
    }>(`/api/orders`),

  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: Record<string, unknown> }>(`/api/auth/login`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: Record<string, unknown>) =>
    request<{ token: string; user: Record<string, unknown> }>(`/api/auth/signup`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: true; resetToken?: string; expiresAt?: string }>(`/api/auth/forgot-password`, {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    request<{ ok: true }>(`/api/auth/reset-password`, {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),


  // Profile
  getProfile: () => request<{ user: Record<string, unknown> }>(`/api/profile`),
  updateProfile: (payload: Record<string, unknown>) =>
    request<{ user: Record<string, unknown> }>(`/api/profile`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};

// Hyderabad listed first \u2014 CITIES[0] is used as the default city wherever a default is
// needed (the homepage before a profile loads, the onboarding modal's initial selection).
export const CITIES = ["Hyderabad", "Bengaluru", "Mumbai", "Delhi", "Chennai", "Pune"] as const;

