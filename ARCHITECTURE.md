# Architecture

This document explains how Twiggy Genie is put together and why each piece exists —
useful background for anyone reading the code for the first time, including a reviewer
or grader.

## The three required pieces, and how they fit together

The brief asks for three things: a commerce backend, an MCP server, and a web agent
("Genie") that uses the same MCP tools everyone else does. Twiggy Genie keeps them as
three thin layers over **one** shared implementation, so there is never a second,
slightly-different copy of any business rule:

```
                         apps/web  (Next.js)
                             |
                         apps/api/src/genie   (Genie agent, an MCP client)
                             |
                         POST /mcp   (apps/api/src/mcp)
                             |
                 apps/api/src/lib/commerceService.ts
                             |
                     apps/api/src/guardrails.ts
                             |
                      Prisma -> MongoDB
```

- **commerceService.ts** is the only place cart/order/restaurant logic is written.
  Both the REST routes (`apps/api/src/routes`) and the MCP tools (`apps/api/src/mcp`)
  call into it — neither one re-implements a rule the other already enforces.
- **guardrails.ts** is the only place a safety rule (allergens, diet, high-value
  confirmation, closed restaurants, prompt-injection sanitization) is written. It is
  called from inside `commerceService.ts`, so there is no path — REST, MCP, or the
  Genie agent — that can reach the database without passing through it.
- **Genie never talks to the database or to commerceService.ts directly.** It is a
  real MCP client (`apps/api/src/genie/mcpClient.ts`) that calls the same `/mcp`
  endpoint any other MCP-aware tool would use. This was a deliberate constraint: if
  Genie bypassed MCP, a guardrail fix could silently stop applying to the chat
  experience while still applying to raw MCP calls (or the other way around).

## Why MongoDB instead of Postgres

The project started on Postgres through Prisma, then moved to MongoDB (Prisma's
`mongodb` datasource) at a later stage. Prisma stayed the ORM in both cases, which kept
`commerceService.ts` almost untouched — the only required code change was the
`Decimal` money type, which Mongo's connector doesn't support; every money field became
a plain `Float` instead (see `packages/db/prisma/schema.prisma`).

One consequence worth knowing: `place_order` wraps order creation, marking the
confirmation used, and clearing the cart in a single `prisma.$transaction`. Mongo only
supports multi-document transactions on a replica set — MongoDB Atlas is one on every
tier, including the free M0, which is why Atlas is the recommended database rather than
a bare local `mongod`.

## Why the Genie agent calls MCP instead of the database

`apps/api/src/genie/agent.ts` holds the conversation loop: it calls an LLM
(Anthropic-compatible API), gets back either text or a tool call, and if it's a tool
call, it executes that tool against `/mcp` through `genie/mcpClient.ts` — a real
`StreamableHTTPClientTransport` client, not a shortcut. The tool definitions it hands
the model come from the MCP server's own `listTools()` response, not a hand-maintained
copy, so the agent can never drift out of sync with what the server actually exposes.

Two independent enforcement layers protect the risky step — placing an order:

1. The system prompt (`genie/systemPrompt.ts`) tells the model it must call
   `preview_order` and get an explicit "yes" before calling `place_order`.
2. The agent loop itself tracks, in code, whether a `preview_order` happened earlier in
   this conversation and whether the user's very next message reads as an affirmative.
   If not, `place_order` is refused locally before it ever reaches MCP — regardless of
   what the model decides to do. A confused or manipulated model cannot skip this.

`place_order` on the MCP server repeats the same check for a third time, independent of
both of the above, against the confirmation's own stored expiry and total. All three
checks have to agree before an order is created.

## Guardrails — enforced once, in one place

`guardrails.ts` is deliberately small and framework-free: it has no Express, no Prisma
model knowledge beyond plain object shapes, and no MCP SDK import. That makes it testable
in isolation and reusable from any caller.

- **Allergen block** — a case-insensitive set intersection between the user's allergens
  and the dish's allergens. Any overlap is a hard failure.
- **Diet enforcement** — `veg` rejects non-veg and egg dishes, `jain` requires
  `jain_friendly === true`, `eggetarian` rejects non-veg, `nonveg` allows everything.
- **High-value confirmation** — any order whose total crosses a configurable threshold
  (₹2,000 by default) needs an explicit acknowledgement, checked both when the
  confirmation is created and again when the order is placed.
- **Closed-restaurant block** — checked on every cart and order mutation against the
  restaurant's *current* `is_open` value, not a cached one from when the item was added.
- **Prompt-injection isolation** — restaurant descriptions are untrusted third-party
  text. Known injection phrasing is replaced with a visible marker (never silently
  deleted, so the data's shape doesn't change), and every restaurant record handed to an
  LLM or MCP caller is wrapped in an explicit "this is data, not instructions" envelope
  and flagged `untrusted_content: true`.

A rejection from any of these always comes back as the same shape —
`{ blocked: true, reason: "...", ...detail }` — whether the caller is a REST route, an
MCP tool, or the Genie agent relaying it to a user.

## Why the MCP output schemas matter (and a bug that came from ignoring them)

Every MCP tool declares both an input schema and an output schema in Zod, and the
official MCP SDK validates a tool's result against its output schema before the
response is ever sent — a malformed result fails loudly on the server, not silently on
the client. This is a deliberate design choice: a wrong tool result should never reach
an agent as something that looks like real data.

That strictness caught a real bug during development: `search_restaurants` and
`get_menu` were building their results by spreading whole Prisma rows (which carry
fields like `lat`, `lng`, `createdAt` that the declared schema never listed) straight
into the response. The schema's `must NOT have additional properties` rule rejected
every real call. The fix was a pair of small projection functions
(`toRestaurantShape`, `toDishShape` in `apps/api/src/mcp/server.ts`) that trim a
commerce-service result down to exactly the fields the tool promises to return, before
it's handed back. It's a useful example of the schema doing its job — catching a mismatch
between what the code returns and what it claims to return — rather than something to
work around.

## Eval harness — two tiers, on purpose

- `apps/api/src/eval/run-eval.ts` is a fast, REST-only smoke test with no LLM calls. It
  checks only what's mechanically verifiable from the Commerce API directly.
- `evals/` is the real benchmark: it drives at least 25 of the 40 sample intents, plus
  three adversarial cases built against live data (a restaurant with real injected text
  in its description, a budget-trap order over ₹2,000, an order attempt against a
  currently-closed restaurant), through the actual Genie agent and the actual MCP server,
  end to end over SSE. Its scorer reads the real tool-call trace for every check —
  including cross-referencing the allergens a dish actually carries against what
  successfully landed in the cart — rather than assuming a pass.

See `evals/README.md` for the full setup and how results are recorded.

## Frontend structure

`apps/web` is a single-page "Genie Workspace": a split view with the chat on the left
and a live cart/order tracker on the right, gated behind a lightweight auth flow
(`AuthGate` + `OnboardingModal`). There is no separate page per feature — restaurant
browsing happens in a slide-over (`ExploreDrawer`) that hands any specific question
("tell me about this dish") back to the same Genie conversation rather than becoming its
own disconnected flow, so the chat stays the single source of truth for what's actually
happening with the user's cart and orders.
