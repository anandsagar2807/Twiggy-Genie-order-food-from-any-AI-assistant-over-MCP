/**
 * POST /api/genie/chat — the Genie agent endpoint, streaming SSE events as the agent works.
 *
 * Request body: { conversationId: string, message: string }
 * Response: text/event-stream of GenieSseEvent payloads (see genie/sseEvents.ts) —
 * text_delta, tool_start, tool_end, cart_updated, order_preview, order_status,
 * clarifying_question (currently expressed as a text_delta ending the turn without a tool
 * call — the model asks its one question as plain text), done, error.
 *
 * Auth: standard bearer token (requireAuth) — the SAME token kind contract as every other
 * route and the MCP server itself (a normal login token or an eval token).
 */
import { Router } from "express";
import { z } from "zod";
import { AuthedRequest, requireAuth } from "../middleware/auth";
import { runGenieTurn } from "./agent";
import { SseEmitter } from "./sseEvents";

export const genieRouter = Router();
genieRouter.use(requireAuth);

const chatSchema = z.object({
  conversationId: z.string().min(1),
  message: z.string().min(1),
});

genieRouter.post("/chat", async (req: AuthedRequest, res, next) => {
  try {
    const body = chatSchema.parse(req.body);

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const emitter = new SseEmitter((chunk) => res.write(chunk));
    const heartbeat = setInterval(() => emitter.comment("heartbeat"), 15_000);

    req.on("close", () => {
      clearInterval(heartbeat);
    });

    try {
      await runGenieTurn({
        userId: req.auth!.sub,
        conversationId: body.conversationId,
        userMessage: body.message,
        emitter,
      });
    } catch (err) {
      emitter.send({ type: "error", message: (err as Error).message });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  } catch (err) {
    next(err);
  }
});
