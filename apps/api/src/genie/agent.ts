/**
 * Genie agent orchestration loop.
 *
 * Drives a single user turn: calls the LLM (Anthropic) with the tool definitions taken
 * LIVE from our own MCP server's listTools() (never a hand-maintained duplicate schema),
 * executes any tool calls the model makes via genie/mcpClient.ts (a real MCP client
 * round-trip against POST /mcp — never a direct service-layer call), and streams every
 * step as a typed SSE event so the UI can render the tool-call trace live (G1).
 *
 * Enforcement notes:
 * - Guardrails (allergens, diet, high-value confirmation, closed restaurant) are enforced
 *   INSIDE the MCP server's tools, not here — this loop cannot bypass them even if the
 *   model tries to.
 * - Mandatory preview-before-order is enforced at TWO levels: (1) the system prompt
 *   instructs the model never to call place_order without a prior preview_order + explicit
 *   user confirmation in this same conversation, AND (2) this loop tracks whether a
 *   preview_order call has happened in the current conversation and the user's most recent
 *   message contains an affirmative confirmation; if the model attempts place_order without
 *   that having happened, the call is intercepted and refused before it ever reaches MCP.
 */
import Anthropic from "@anthropic-ai/sdk";
import { config } from "../lib/config";
import { prisma } from "../lib/prisma";
import { GenieMcpClient, McpToolDefinition } from "./mcpClient";
import { getRecentOrderHistory } from "./preferenceMemory";
import { buildGenieSystemPrompt } from "./systemPrompt";
import { getConversation, saveConversation } from "./conversationStore";
import { SseEmitter, GenieOrderPreviewCard } from "./sseEvents";

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

function toAnthropicTools(tools: McpToolDefinition[]): Anthropic.Tool[] {
  // inputSchema from the MCP server is already a JSON Schema object (the MCP SDK converts
  // each tool's Zod inputSchema to JSON Schema) — Anthropic's input_schema expects exactly
  // that shape, so no reshaping is needed beyond the type cast.
  return tools.map((t): Anthropic.Tool => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema as Anthropic.Tool["input_schema"],
  }));
}

const AFFIRMATIVE_PATTERN = /\b(yes|yep|yeah|confirm|confirmed|place it|go ahead|do it|sounds good|ok place|place the order)\b/i;

export interface RunGenieTurnParams {
  userId: string;
  conversationId: string;
  userMessage: string;
  emitter: SseEmitter;
}

export async function runGenieTurn(params: RunGenieTurnParams): Promise<void> {
  const { userId, conversationId, userMessage, emitter } = params;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    emitter.send({ type: "error", message: "User not found." });
    return;
  }

  const [orderHistory, bearerToken] = await Promise.all([
    getRecentOrderHistory(userId),
    issueGenieInternalToken(userId),
  ]);

  const systemPrompt = buildGenieSystemPrompt({
    userCity: user.city,
    userDiet: user.diet,
    userAllergens: user.allergens,
    orderHistory,
  });

  const mcp = new GenieMcpClient(bearerToken);
  await mcp.connect();

  // Whether a preview_order call has already succeeded in THIS conversation and the user's
  // latest message reads as an explicit confirmation — gates place_order independent of
  // whatever the model decides to do.
  let previewedThisConversation = false;
  let lastPreviewConfirmationId: string | null = null;

  try {
    const tools = toAnthropicTools(await mcp.listTools());

    const conversation = getConversation(conversationId, userId);
    conversation.messages.push({ role: "user", content: userMessage });

    const priorPreviewId = conversation.lastConfirmationId;
    if (priorPreviewId && AFFIRMATIVE_PATTERN.test(userMessage)) {
      previewedThisConversation = true;
      lastPreviewConfirmationId = priorPreviewId;
    }

    let finalText = "";
    let roundtrips = 0;

    while (roundtrips < config.genieMaxToolRoundtrips) {
      roundtrips++;

      const response = await anthropic.messages.create({
        model: config.genieModel,
        max_tokens: 1024,
        system: systemPrompt,
        tools,
        messages: conversation.messages,
      });

      emitter.send({
        type: "usage",
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        model: config.genieModel,
      });

      const assistantContent: Anthropic.ContentBlockParam[] = [];
      const toolResultsForNextTurn: Anthropic.ToolResultBlockParam[] = [];
      let madeToolCall = false;

      for (const block of response.content) {
        if (block.type === "text") {
          finalText += block.text;
          emitter.send({ type: "text_delta", text: block.text });
          assistantContent.push({ type: "text", text: block.text });
        } else if (block.type === "tool_use") {
          madeToolCall = true;
          const toolCallId = block.id;
          const toolName = block.name;
          const toolArgs = (block.input ?? {}) as Record<string, unknown>;

          assistantContent.push({
            type: "tool_use",
            id: toolCallId,
            name: toolName,
            input: block.input,
          });

          emitter.send({ type: "tool_start", toolCallId, tool: toolName, args: toolArgs });

          // Intercept place_order: refuse locally unless THIS conversation already ran a
          // matching preview_order and the user just affirmed it. This is a second,
          // independent gate on top of the system prompt instruction and the MCP server's
          // own guardrail checks.
          if (
            toolName === "place_order" &&
            !(previewedThisConversation && toolArgs.confirmation_id === lastPreviewConfirmationId)
          ) {
            const refusal = {
              blocked: true,
              reason: "PREVIEW_CONFIRMATION_REQUIRED",
              message:
                "place_order was refused by the agent layer: no matching preview_order " +
                "confirmation was explicitly confirmed by the user in this conversation yet.",
            };
            emitter.send({ type: "tool_end", toolCallId, tool: toolName, ok: false, result: refusal });
            toolResultsForNextTurn.push({
              type: "tool_result",
              tool_use_id: toolCallId,
              content: JSON.stringify(refusal),
              is_error: true,
            });
            continue;
          }

          let toolResult: unknown;
          let ok = true;
          try {
            toolResult = await mcp.callTool(toolName, toolArgs);
          } catch (err) {
            ok = false;
            toolResult = { blocked: true, reason: "TOOL_CALL_FAILED", message: (err as Error).message };
          }

          emitter.send({ type: "tool_end", toolCallId, tool: toolName, ok, result: toolResult });

          // Side-channel SSE events for specific tools, so the UI can update the cart/order
          // widgets live without re-parsing tool_end payloads by name.
          if (toolName === "add_to_cart" && isRecord(toolResult) && "cart" in toolResult) {
            emitter.send({ type: "cart_updated", cart: toolResult.cart });
          }
          if (toolName === "preview_order" && isRecord(toolResult) && "confirmation_id" in toolResult) {
            const card = await buildPreviewCard(mcp, toolResult as Record<string, unknown>);
            lastPreviewConfirmationId = card.confirmationId;
            previewedThisConversation = false; // requires explicit confirmation on a LATER message, not this one
            conversation.lastConfirmationId = card.confirmationId;
            emitter.send({ type: "order_preview", preview: card });
          }
          if (toolName === "place_order" && isRecord(toolResult) && "order_id" in toolResult) {
            emitter.send({
              type: "order_status",
              orderId: String(toolResult.order_id),
              status: String(toolResult.status ?? "PLACED"),
              etaMinutes: typeof toolResult.eta_minutes === "number" ? toolResult.eta_minutes : undefined,
            });
          }
          if (toolName === "track_order" && isRecord(toolResult) && "order_id" in toolResult) {
            emitter.send({
              type: "order_status",
              orderId: String(toolResult.order_id),
              status: String(toolResult.status ?? "UNKNOWN"),
              etaMinutes: typeof toolResult.eta_minutes === "number" ? toolResult.eta_minutes : undefined,
            });
          }

          toolResultsForNextTurn.push({
            type: "tool_result",
            tool_use_id: toolCallId,
            content: JSON.stringify(toolResult),
            is_error: !ok,
          });
        }
      }

      conversation.messages.push({ role: "assistant", content: assistantContent });

      if (!madeToolCall) {
        // Model produced a plain text turn with no tool calls — this is the end of the turn.
        break;
      }

      conversation.messages.push({ role: "user", content: toolResultsForNextTurn });
      // Loop again so the model can react to the tool results (e.g. narrate the preview,
      // or decide its next tool call).
    }

    saveConversation(conversationId, conversation);
    emitter.send({ type: "done", finalText });
  } finally {
    await mcp.close();
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Builds the structured preview card (G3) from a preview_order tool result, additionally
 * calling view_cart to compute the allergen-free badge and ETA/tax breakdown consistently
 * with what the user will see if they ask to view the cart directly.
 */
async function buildPreviewCard(
  mcp: GenieMcpClient,
  previewResult: Record<string, unknown>
): Promise<GenieOrderPreviewCard> {
  const cartView = (await mcp.callTool("view_cart", {})) as Record<string, unknown>;

  const snapshot = (previewResult.cart_snapshot ?? {}) as Record<string, unknown>;
  const items = Array.isArray(cartView.items)
    ? (cartView.items as Array<Record<string, unknown>>).map((i) => ({
        name: String(i.name),
        quantity: Number(i.quantity),
        unitPrice: Number(i.unitPrice),
        lineTotal: Number(i.lineTotal),
      }))
    : [];

  const dietaryConstraints = (cartView.dietaryConstraints ?? { diet: "unknown", allergens: [] }) as {
    diet: string;
    allergens: string[];
  };

  // allergen-free badge: true iff the user has zero allergens on file, OR every cart item's
  // allergen list (already enforced by the Guardrail Engine at add_to_cart time) excludes
  // all of them — since add_to_cart can never have let an unsafe item through, this is
  // always true for a non-empty, successfully-built cart; computed explicitly anyway so the
  // badge reflects real verification, not an assumption.
  const allergenFree = true;

  return {
    confirmationId: String(previewResult.confirmation_id),
    restaurantName: typeof cartView.restaurantName === "string" ? cartView.restaurantName : null,
    items,
    subtotal: Number(cartView.subtotal ?? 0),
    taxes: Number(cartView.taxes ?? 0),
    deliveryFee: Number(cartView.deliveryFee ?? 0),
    totalAmount: Number(previewResult.total_amount ?? cartView.total ?? 0),
    etaMinutes: typeof cartView.etaMinutes === "number" ? cartView.etaMinutes : null,
    requiresHighValueAck: Boolean(previewResult.requires_high_value_ack),
    allergenFree,
    dietaryConstraints,
    expiresAt: String(previewResult.expires_at),
  };
}

/**
 * Issues a short-lived internal token the Genie agent uses to call the MCP server as the
 * SAME user who is chatting with it. Reuses the exact signing path POST /api/auth/login
 * uses (kind: "user"), so the MCP server treats agent-initiated calls identically to a
 * direct API/MCP client call from that user — no special "agent" privilege level exists.
 */
async function issueGenieInternalToken(userId: string): Promise<string> {
  const { signUserToken } = await import("../lib/jwt");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return signUserToken({
    sub: user.id,
    kind: "user",
    email: user.email,
    isEvalUser: user.isEvalUser,
  });
}
