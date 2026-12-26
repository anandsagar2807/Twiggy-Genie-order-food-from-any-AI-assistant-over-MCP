/**
 * Express wiring for the Remote MCP Server — mounted at config.mcpPath (default /mcp).
 *
 * Uses the MCP SDK's StreamableHTTP transport in STATELESS mode: a fresh McpServer +
 * transport is created per request, scoped to the Authorization token's user. This keeps
 * tool execution correctly isolated per caller (no shared session state across users) and
 * matches how the REST routes are already scoped per-request via requireAuth.
 */
import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { createTwiggyGenieMcpServer } from "./server";

export const mcpRouter = Router();

mcpRouter.post("/", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const server = createTwiggyGenieMcpServer(req.auth!);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless: no session persisted across requests
    });

    res.on("close", () => {
      transport.close();
      server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("MCP request failed:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
});

// MCP clients may probe with GET/DELETE for session management; since this server is
// stateless, respond with 405 per the MCP streamable-HTTP spec's guidance for servers
// that don't support server-to-client notifications/sessions outside of POST.
mcpRouter.get("/", (_req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed — this MCP server is stateless (POST only)." },
    id: null,
  });
});

mcpRouter.delete("/", (_req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed — this MCP server is stateless (POST only)." },
    id: null,
  });
});
