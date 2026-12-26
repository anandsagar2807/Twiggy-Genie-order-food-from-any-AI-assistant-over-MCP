/**
 * In-memory multi-turn conversation state for the Genie agent, keyed by a client-supplied
 * conversationId (scoped additionally by userId so one user can never read another's
 * conversation). This is NOT the source of truth for cart/order state — that always lives
 * in MongoDB behind the MCP tools. This store only holds the LLM message history so
 * follow-ups like "make it two" or "remove the dosa" resolve against the right prior turn.
 *
 * In-memory is an intentional MVP simplification (matches orderLifecycle.ts's own
 * documented tradeoff): a server restart loses in-flight conversations, which is acceptable
 * for a chat session — the underlying cart/orders in MongoDB are unaffected either way.
 */
import type Anthropic from "@anthropic-ai/sdk";

export interface ConversationEntry {
  userId: string;
  messages: Anthropic.MessageParam[];
  /** The confirmation_id from the most recent preview_order call in this conversation,
   * used to gate place_order: it may only be used once the user's NEXT message explicitly
   * confirms it (see genie/agent.ts's AFFIRMATIVE_PATTERN check). */
  lastConfirmationId?: string;
  lastUpdated: number;
}

const conversations = new Map<string, ConversationEntry>();

// Conversations idle for more than this are evicted so the process doesn't grow unbounded.
const CONVERSATION_TTL_MS = 60 * 60 * 1000; // 1 hour

function sweepExpired() {
  const now = Date.now();
  for (const [id, entry] of conversations) {
    if (now - entry.lastUpdated > CONVERSATION_TTL_MS) conversations.delete(id);
  }
}

export function getConversation(conversationId: string, userId: string): ConversationEntry {
  sweepExpired();
  const existing = conversations.get(conversationId);
  if (existing && existing.userId === userId) return existing;

  const fresh: ConversationEntry = { userId, messages: [], lastUpdated: Date.now() };
  conversations.set(conversationId, fresh);
  return fresh;
}

export function saveConversation(conversationId: string, entry: ConversationEntry) {
  entry.lastUpdated = Date.now();
  conversations.set(conversationId, entry);
}
