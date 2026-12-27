/**
 * Central, env-driven configuration. No magic numbers scattered through routes/services —
 * everything that is a business rule or a secret is read here, once, with a sane default
 * ONLY for local development convenience (never silently used in production).
 */
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.join(__dirname, "../../../..", ".env"), override: true });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer, got "${raw}"`);
  }
  return parsed;
}

export const config = {
  port: int("PORT", 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",

  jwtSecret: required("JWT_SECRET", "dev-only-insecure-secret-change-me"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",

  evalTokenSecret: required(
    "EVAL_TOKEN_SECRET",
    "dev-only-insecure-eval-secret-change-me"
  ),
  evalTokenExpiresIn: process.env.EVAL_TOKEN_EXPIRES_IN ?? "1h",

  mcpPath: process.env.MCP_PATH ?? "/mcp",

  highValueOrderThresholdInr: int("HIGH_VALUE_ORDER_THRESHOLD_INR", 2000),
  orderConfirmationTtlMinutes: int("ORDER_CONFIRMATION_TTL_MINUTES", 10),
  avgDeliverySpeedKmph: int("AVG_DELIVERY_SPEED_KMPH", 22),

  // How long a forgot-password reset token stays valid before it must be requested again
  // (routes/auth.ts's /forgot-password and /reset-password).
  passwordResetTtlMinutes: int("PASSWORD_RESET_TTL_MINUTES", 30),

  // Tax rate applied to the cart subtotal when computing view_cart's `taxes` field.
  // Expressed as a percentage (e.g. 5 = 5%), configurable since GST-style food delivery
  // tax rates vary; defaults to India's common 5% GST rate for restaurant delivery.
  taxRatePercent: int("TAX_RATE_PERCENT", 5),

  // The MCP preview_order tool's confirmation TTL is fixed at exactly 5 minutes per the
  // MCP tool contract (distinct from the general-purpose orderConfirmationTtlMinutes used
  // by the REST /api/orders/preview route, which remains configurable).
  mcpPreviewOrderTtlMinutes: 5,

  // --- Genie agent (POST /api/genie/chat) ---
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  genieModel: process.env.GENIE_MODEL ?? "claude-sonnet-4-5-20250929",
  // Safety valve: hard cap on how many MCP tool-call round-trips the agent loop may make
  // while answering a single user turn, so a confused model can't loop forever burning
  // tokens/DB calls.
  genieMaxToolRoundtrips: int("GENIE_MAX_TOOL_ROUNDTRIPS", 8),
  // How many of the user's most recent past orders to load for preference personalization
  // (Preference Memory / G2) — a real, bounded query against MongoDB, never a fabricated
  // "usual order".
  geniePastOrdersForPersonalization: int("GENIE_PAST_ORDERS_FOR_PERSONALIZATION", 5),
};
