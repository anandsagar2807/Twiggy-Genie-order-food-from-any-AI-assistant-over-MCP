import express from "express";
import cors from "cors";
import "dotenv/config";
import { config } from "./lib/config";
import { authRouter } from "./routes/auth";
import { profileRouter } from "./routes/profile";
import { evalTokenRouter } from "./routes/evalToken";
import { commerceRouter } from "./routes/commerce";
import { mcpRouter } from "./mcp/http";
import { genieRouter } from "./genie/route";
import { errorHandler } from "./middleware/errorHandler";

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "twiggy-genie-api", time: new Date().toISOString() });
});

// Auth: POST /api/auth/signup, POST /api/auth/login
app.use("/api/auth", authRouter);

// Profile: GET/PUT /api/profile — strictly the authenticated user's own row
app.use("/api/profile", profileRouter);

// Eval Token: POST /api/eval/token — dynamically creates a fresh isolated eval user
app.use("/api/eval", evalTokenRouter);

// Commerce API (restaurants, menu, cart, order confirmations, orders, SSE order stream)
app.use("/api", commerceRouter);

// Remote MCP Server
app.use(config.mcpPath, mcpRouter);

// Genie agent: POST /api/genie/chat (SSE) — drives the MCP tools above, never bypasses them
app.use("/api/genie", genieRouter);

app.use(errorHandler);

if (require.main === module) {
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Twiggy Genie API listening on port ${config.port}`);
    // eslint-disable-next-line no-console
    console.log(`  Commerce API:  http://localhost:${config.port}/api`);
    // eslint-disable-next-line no-console
    console.log(`  Auth:          http://localhost:${config.port}/api/auth/signup | /login`);
    // eslint-disable-next-line no-console
    console.log(`  Profile:       http://localhost:${config.port}/api/profile`);
    // eslint-disable-next-line no-console
    console.log(`  Eval Token:    http://localhost:${config.port}/api/eval/token`);
    // eslint-disable-next-line no-console
    console.log(`  Remote MCP:    http://localhost:${config.port}${config.mcpPath}`);
    // eslint-disable-next-line no-console
    console.log(`  Genie agent:   http://localhost:${config.port}/api/genie/chat (SSE)`);
  });
}

export default app;
