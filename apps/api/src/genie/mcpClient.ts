/**
 * MCP client for the Genie agent — connects to OUR OWN Remote MCP Server (mounted at
 * config.mcpPath, e.g. POST /mcp) as a genuine MCP client over the Streamable HTTP
 * transport, using the official MCP SDK. This is the ONLY way the Genie agent touches
 * commerce data: it NEVER imports lib/commerceService.ts directly. Every restaurant
 * lookup, cart mutation, preview, order placement, tracking, or cancellation the agent
 * performs goes through an actual MCP tools/call request-response round trip against the
 * same server MCP Inspector/Claude Desktop/Cursor connect to — so the Guardrail Engine
 * enforcement, Zod schemas, and injection sanitization are exercised identically whether a
 * human-attached MCP client or our own Genie agent is calling.
 *
 * One client instance is created per chat request, scoped to that request's bearer token
 * (a user or eval token — same contract the HTTP layer already accepts), and torn down when
 * the turn finishes.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { config } from "../lib/config";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: unknown;
}

export class GenieMcpClient {
  private client: Client;
  private transport: StreamableHTTPClientTransport;
  private connected = false;

  constructor(private readonly bearerToken: string) {
    const mcpUrl = new URL(`http://localhost:${config.port}${config.mcpPath}`);
    this.transport = new StreamableHTTPClientTransport(mcpUrl, {
      requestInit: {
        headers: { Authorization: `Bearer ${this.bearerToken}` },
      },
    });
    this.client = new Client({ name: "twiggy-genie-agent", version: "1.0.0" }, { capabilities: {} });
  }

  async connect() {
    if (this.connected) return;
    await this.client.connect(this.transport);
    this.connected = true;
  }

  async close() {
    if (!this.connected) return;
    await this.client.close();
    this.connected = false;
  }

  /** Lists the MCP server's tools exactly as it advertises them — never a hardcoded list,
   * so the agent's tool-calling surface always matches whatever the server actually exposes. */
  async listTools(): Promise<McpToolDefinition[]> {
    const result = await this.client.listTools();
    return result.tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
      inputSchema: t.inputSchema,
    }));
  }

  /** Calls an MCP tool by name with the given arguments, returning its parsed structured
   * content when present, else the parsed JSON from its text content. */
  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    const result = await this.client.callTool({ name, arguments: args });

    if (result.structuredContent) {
      return result.structuredContent;
    }

    const textBlock = Array.isArray(result.content)
      ? result.content.find((c: any) => c.type === "text")
      : undefined;
    if (textBlock && "text" in textBlock) {
      try {
        return JSON.parse((textBlock as { text: string }).text);
      } catch {
        return { raw: (textBlock as { text: string }).text };
      }
    }
    return { raw: null };
  }
}
