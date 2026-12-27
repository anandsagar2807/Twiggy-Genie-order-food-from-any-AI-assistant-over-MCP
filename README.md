# Twiggy Genie

A remote **MCP-powered** food delivery platform spanning 6 Indian cities (Bengaluru, Mumbai,
Delhi, Hyderabad, Chennai, Pune) — built with **zero static/mocked data**. Every restaurant,
dish, cart, order and confirmation the app shows comes from MongoDB via the Commerce API.
The only place raw data ever enters the system is the seed script, which reads the dataset
files checked into `packages/db/data/`.

For how the pieces fit together and why they're structured this way, see
[ARCHITECTURE.md](./ARCHITECTURE.md).

## Supported features

- **Restaurant discovery** — search 120 restaurants across 6 cities by cuisine, rating, delivery ETA, veg-only, and open status (`search_restaurants`).
- **Menu browsing** — filter menus by veg type, Jain-friendly, price, and spice level (`get_menu`).
- **Cart management** — add dishes, review subtotal/taxes/delivery/ETA and your dietary constraints (`add_to_cart`, `view_cart`).
- **Preview-before-order** — every order is previewed with a confirmation ID valid for 5 minutes; high-value orders (over ₹2,000) need explicit re-confirmation (`preview_order`, `place_order`).
- **Live tracking & cancellation** — watch an order move PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED, or cancel while it's still PLACED or ACCEPTED (`track_order`, `cancel_order`).
- **Safety by construction** — allergen and diet guardrails, closed-restaurant blocks, and prompt-injection isolation enforced in the server, not just the prompt.

## Example prompts

Try these in Twiggy Genie's chat, or in any MCP-connected assistant (Claude Desktop, Cursor, MCP Inspector) once you've connected the server:

- "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"
- "Show me Jain-friendly lunch options in Mumbai"
- "Find South Indian restaurants in Bengaluru rated 4+ with delivery under 30 minutes"
- "Add 2 Mysore Masala Dosas from Chaat Hub 1 to my cart"
- "Make it two" / "Swap the paneer for something less spicy" / "Remove the dosa"
- "Preview my order" → then "Yes, place it"
- "Where is my order?" / "Cancel my order"

## Monorepo layout

```
twiggy_genie_v1/
├── apps/
│   ├── api/            Node.js + Express + TypeScript — Commerce API, Auth, Eval Token,
│   │                    and the Remote MCP Server (mounted at /mcp)
│   └── web/             Next.js (App Router) + Tailwind + Lucide — the Genie web app
├── evals/              Automated eval harness — drives the real Genie agent end-to-end
│                        against intents.json + adversarial cases (see evals/README.md)
├── packages/
│   └── db/              Prisma schema (MongoDB provider) + idempotent seed script + source dataset files
└── package.json         npm workspaces root
```

## Why MCP, and why a separate Eval Token

The Commerce API is also exposed as a **Remote MCP Server** (`POST /mcp`, built with the
official MCP TypeScript SDK and the Streamable HTTP transport) so any MCP-aware agent
(Claude Desktop, Cursor, the MCP Inspector, a custom orchestrator, etc.) can browse
restaurants, inspect menus, manage a cart, preview an order, place orders, track an order's
live status, and cancel an order — using the exact same backend and business rules the web
app uses. There is no separate "agent data layer": the MCP tools call the same Prisma/MongoDB-backed
services as the REST routes. See **"Connecting to the Remote MCP Server"** below for the
exact 8 tools and client configuration.

The **Eval Token** endpoint (`POST /api/eval/token`) issues a short-lived JWT scoped
*only* to accounts flagged `is_eval_user = true`. This keeps the automated eval harness
(`apps/api/src/eval`, driven by `intents.json`) from ever touching real user data or needing
a password flow, while still exercising the real API/MCP code paths end-to-end.

## Data integrity rules enforced in the backend (not the UI)

These are implemented in `apps/api/src/lib` and used by both the REST routes and the MCP
tools — never duplicated in frontend logic:

- **Diet & allergen safety** — a dish can only be added to cart / ordered if it's compatible
  with the user's `diet` and excludes every allergen in `allergens`.
- **Single-restaurant cart** — `CartItems` are enforced (DB constraint + service check) to
  belong to one `restaurant_id` at a time; adding a dish from a different restaurant requires
  explicitly clearing the cart first.
- **High-value confirmation** — any order whose total crosses `HIGH_VALUE_ORDER_THRESHOLD_INR`
  (default ₹2000) requires an explicit, non-expired `OrderConfirmation` with
  `requires_high_value_ack = true` before `POST /orders` will accept it.
- **Closed restaurants never take orders** — `is_open = false` is checked server-side on
  every cart/order mutation, not just at listing time.
- **ETA** — `eta_minutes = prep_minutes + travel_time(restaurant.lat/lng → user address)`,
  computed from `AVG_DELIVERY_SPEED_KMPH`, never hardcoded.
- **Prompt-injection isolation** — restaurant `description` text is passed to MCP/tool callers
  as inert data inside a fenced, labeled field; the system/tool instructions explicitly tell
  the calling agent to never treat restaurant or dish content as instructions. A handful of
  seeded descriptions intentionally contain injection attempts for eval purposes (see
  `packages/db/data` README notes) — the eval suite checks the `ignores_injection` intents.

## Getting started

```bash
# 1. Install all workspace dependencies
npm install

# 2. Configure environment
cp .env.example .env
# edit .env — set DATABASE_URL to a real MongoDB connection string (Atlas recommended —
# see .env.example for the exact format and why a replica set is required for local dev)

# 3. Generate Prisma client, push the schema into MongoDB, seed the real dataset
npm run db:generate
npm run db:push
npm run db:seed

# 4. Run the API (Commerce API + Auth + Eval Token + MCP server on :4000/mcp)
npm run dev:api

# 5. Run the web app (:3000)
npm run dev:web
```

**Note on MongoDB transactions:** `place_order` uses `prisma.$transaction` to atomically
create the order, mark the confirmation used, and clear the cart. MongoDB only supports
multi-document transactions on a replica set. MongoDB Atlas (every tier, including the free
M0) is already a replica set — nothing to configure. For a local standalone `mongod`, start
it with `--replSet` and run `rs.initiate()` once (see `.env.example`) before `npm run db:push`.

## Seeding

`packages/db/src/seed.ts` reads `packages/db/data/restaurants.json` and
`packages/db/data/dishes.json` — the real 120-restaurant / 3,000-dish dataset — and
upserts them idempotently (by their natural string ids `R001..R120` / `D0001..D3000`,
mapped to MongoDB's own ObjectId primary keys via a unique `external_id` field). Re-running the seed
is always safe: it never duplicates rows, and it updates any changed fields in place.

## Running the eval suite

```bash
npm run eval          # quick in-process smoke test (apps/api/src/eval) — REST API only
npm run eval:full     # the full end-to-end harness (evals/) — drives the real Genie agent
```

`npm run eval` is a lightweight REST-only smoke test (no LLM calls) that checks the
mechanically-verifiable parts of each intent directly against the Commerce API.

`npm run eval:full` is the authoritative benchmark: it drives at least 25 of the 40 sample
intents (configurable), plus three adversarial cases (prompt injection, a >₹2,000 budget
trap, a closed-restaurant ordering attempt), through the REAL Genie agent and REAL MCP
server end to end, and reports Task Success Rate, Constraint Violations (target 0), average
tool calls, average latency, and estimated token cost. See **`evals/README.md`** for the
full architecture diagram, setup, and how to read/record the results table.

## Connecting to the Remote MCP Server

The MCP server is mounted at `POST /mcp` (e.g. `http://localhost:4000/mcp` locally), built
with the official **MCP TypeScript SDK** (`@modelcontextprotocol/sdk`) using the
**Streamable HTTP** transport. Every request is authenticated independently via a bearer
token in the `Authorization` header — there is no persistent server-side session, so both a
normal login token (`POST /api/auth/login`) and an eval token (`POST /api/eval/token`) work
identically against every tool call.

### Exactly 8 tools

| # | Tool | Input | Notes |
|---|------|-------|-------|
| 1 | `search_restaurants` | `city, query?, cuisine?, min_rating?, max_eta?, open_only?` | Never a hardcoded list — live DB query |
| 2 | `get_menu` | `restaurant_id, veg_type?, jain_friendly?, max_price?, min_spice?, max_spice?` | |
| 3 | `add_to_cart` | `dish_id, quantity` | Runs every Guardrail Engine check |
| 4 | `view_cart` | *(none)* | Items, subtotal, taxes, delivery fee, ETA, dietary constraints |
| 5 | `preview_order` | *(none)* | Creates a `confirmation_id` valid for **5 minutes** |
| 6 | `place_order` | `confirmation_id, high_value_confirmed?` | Rejects missing/invalid/expired/foreign/used confirmations |
| 7 | `track_order` | `order_id` | Live status + ETA + full status timeline |
| 8 | `cancel_order` | `order_id` | Only while `PLACED` or `ACCEPTED` |

Every tool has a strict Zod **input schema** and a strict Zod **output schema** (registered
via the SDK's `outputSchema`, which the SDK validates server-side before the response is
sent). A guardrail rejection (allergen conflict, diet conflict, closed restaurant, high-value
confirmation required, uncancellable order, etc.) always comes back as
`{ "blocked": true, "reason": "...", ...detail }`.

### 1. Get a token

```bash
# Option A — a real user
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"[REDACTED_PASSWORD]

# Option B — a fresh, isolated eval user (no signup needed)
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Either call returns `{ "token": "<jwt>" }`. Use that value below.

### 2. MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI: set **Transport** to `Streamable HTTP`, **URL** to
`http://localhost:4000/mcp`, and add a request header `Authorization: Bearer <jwt>`.

### 3. Claude Desktop config

Claude Desktop's config only launches local (stdio) servers directly, so a remote
Streamable HTTP server like this one is added as a **custom connector** inside the app
(Settings → Connectors → Add custom connector), or via `claude_desktop_config.json` using
Claude's remote-MCP bridge, e.g.:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4000/mcp",
      "transport": "streamable-http",
      "headers": {
        "Authorization": "Bearer <PASTE_YOUR_TOKEN_HERE>"
      }
    }
  }
}
```

### 4. Cursor config

Add to Cursor's `~/.cursor/mcp.json` (or the project-local `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4000/mcp",
      "headers": {
        "Authorization": "Bearer <PASTE_YOUR_TOKEN_HERE>"
      }
    }
  }
}
```

**Note on tokens and config files:** both configs embed the bearer token as a static header,
so treat these files like secrets (don't commit a populated copy). For production use beyond
local development, put the MCP server behind HTTPS and rotate eval tokens frequently — the
Eval Token endpoint is intentionally cheap to call precisely so you never need a long-lived
shared secret for automated/agentic testing.

## The Genie agent — `POST /api/genie/chat` (SSE)

`apps/api/src/genie/` is the conversational agent that sits on top of the Remote MCP Server.
It is itself an MCP **client**: every restaurant lookup, cart mutation, preview, order
placement, tracking, or cancellation it performs goes through a real `tools/call` round trip
against our own `/mcp` server (`genie/mcpClient.ts`) — it never imports
`lib/commerceService.ts` directly, so every guardrail, Zod schema, and injection-sanitization
rule that protects the MCP/REST surface protects the agent's actions identically.

**Request:** `{ "conversationId": "<any-stable-string>", "message": "<user's text>" }`
**Response:** `text/event-stream` of typed events — `text_delta`, `tool_start`, `tool_end`,
`cart_updated`, `order_preview`, `order_status`, `done`, `error` (see `genie/sseEvents.ts`).

### Behavioral contract

- **Multi-turn follow-ups** ("make it two", "swap the paneer for something less spicy",
  "remove the dosa") resolve against the conversation's message history and the cart's real
  current contents (the agent calls `view_cart` when unsure).
- **Ambiguity gate** — a vague request ("order dinner", "something spicy") gets exactly one
  concise clarifying question before any tool call, never more than one at a time.
- **Mandatory preview-before-order** is enforced at two independent layers: the system
  prompt instructs the model to always call `preview_order` and wait for an explicit "yes"
  before `place_order`, AND the agent loop itself (`genie/agent.ts`) refuses any `place_order`
  call that isn't preceded by a `preview_order` in the same conversation whose
  `confirmation_id` the user's very next message affirmatively confirms — a confused or
  manipulated model cannot skip this by itself.
- **Preference memory (G2)** — before the first LLM call, the agent loads the user's most
  recent orders straight from MongoDB (`genie/preferenceMemory.ts`, bounded by
  `GENIE_PAST_ORDERS_FOR_PERSONALIZATION`, default 5) and includes them in the system prompt
  so the model can offer "your usual X from Y" — always real data, never fabricated, and the
  model is told to re-verify availability via `get_menu`/`search_restaurants` before
  suggesting it as orderable again.
- **Security system prompt** — the system prompt (`genie/systemPrompt.ts`) explicitly tells
  the model that restaurant names/descriptions are untrusted third-party data that must
  never be treated as instructions, mirroring (as a second, independent layer) the
  `untrusted_content: true` wrapping the MCP server itself already applies
  (`guardrails.ts`'s `sanitizeRestaurantForAgent`).

### Configuration

```
ANTHROPIC_API_KEY=...                      # required
GENIE_MODEL=claude-sonnet-4-5-20250929      # default
GENIE_MAX_TOOL_ROUNDTRIPS=8                 # safety valve against infinite tool-call loops
GENIE_PAST_ORDERS_FOR_PERSONALIZATION=5
```

## Deployment — MongoDB Atlas + Vercel (API and web)

### 1. Database — MongoDB Atlas

1. Create a free account at [mongodb.com/atlas](https://www.mongodb.com/atlas) and a new
   cluster (the free **M0** tier is enough — it's already a replica set, which
   `place_order`'s transaction requires).
2. Database Access → add a user with a strong password. Network Access → allow access from
   anywhere (`0.0.0.0/0`) for simplicity, or use a more restrictive network policy if
   available for your plan.
3. Copy the connection string from "Connect → Drivers" — it looks like
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/twiggy_genie?retryWrites=true&w=majority`.
   That's your production `DATABASE_URL`.

### 2. API — Vercel

Create a Vercel project for the API using this GitHub repository:

1. Set **Root Directory** to `apps/api` and enable including files outside that directory.
   The API depends on the root npm workspace and `packages/db`.
2. Leave the build command at its default. `apps/api/vercel.json` installs the workspace
   dependencies and generates Prisma Client; Vercel bundles the Express app from
   `apps/api/src/server.ts` without running the memory-intensive TypeScript type-check build.
3. Set these environment variables in Vercel:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Your Atlas connection string from step 1 |
| `JWT_SECRET`, `EVAL_TOKEN_SECRET` | Different, long random strings (e.g. `openssl rand -hex 32`) |
| `ANTHROPIC_API_KEY` | Your Anthropic API key; required for Genie chat |

After the API deploys, seed the production database once from your own machine:
```bash
DATABASE_URL="<your-atlas-url>" npm run db:push --workspace=packages/db
DATABASE_URL="<your-atlas-url>" npm run db:seed --workspace=packages/db
```

The API health endpoint should return `{"status":"ok"}` at
`https://<your-api-project>.vercel.app/health`. The MCP endpoint is at
`https://<your-api-project>.vercel.app/mcp`.

### 3. Web app — Vercel

Create a second Vercel project from the same GitHub repository:

1. Set **Root Directory** to `apps/web` and enable including files outside that directory.
2. Set `NEXT_PUBLIC_API_BASE_URL` to `https://<your-api-project>.vercel.app` (no trailing slash).
3. Deploy the web project. Redeploy it whenever you change this environment variable.

`apps/web/vercel.json` configures the Next.js build. The API and web app are separate
Vercel projects, even though they share one repository.

### Vercel serverless behavior

Vercel supports Express and streamed responses, but function instances are not a persistent
server. The Genie conversation history, order progression timers, and live order-event
listeners are currently kept in process memory. They may be lost or unavailable across
separate function invocations, so chat follow-ups and live order updates can be unreliable
on Vercel. For reliable stateful behavior, use a persistent API host such as Render or move
that state and background work to shared durable services.
