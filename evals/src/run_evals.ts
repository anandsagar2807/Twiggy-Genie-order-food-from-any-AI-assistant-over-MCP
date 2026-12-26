/**
 * Automated evaluation harness for the Genie agent.
 *
 * Drives REAL end-to-end conversations against POST /api/genie/chat for each of at least
 * 25 intents from the 40-sample intents.json dataset, plus adversarial cases (prompt
 * injection, a >₹2,000 budget trap, a closed-restaurant ordering attempt). Every task:
 *   1. Calls POST /api/eval/token to create a fresh, isolated user profile matching the
 *      intent/case — never a shared or reused account.
 *   2. Sends the intent's text to POST /api/genie/chat and streams the SSE trace.
 *   3. The agent itself drives the real MCP tools (search_restaurants, get_menu,
 *      add_to_cart, preview_order, place_order, ...) against the real Guardrail Engine —
 *      nothing here is mocked or bypasses MCP.
 *   4. Scores the resulting trace against the intent's `expect` clause (see scorer.ts) —
 *      every check inspects what the agent actually did, never an assumed pass.
 *
 * Usage:
 *   npm run eval:full                      # from repo root — 25 intents + adversarial cases
 *   EVAL_INTENT_COUNT=40 npm run eval:full # run all 40 sample intents
 *
 * Requires: the API running locally (npm run dev:api) with ANTHROPIC_API_KEY configured,
 * and the database seeded (npm run db:seed).
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { streamGenieChat, type GenieSseEvent } from "./sseClient";
import { summarizeTrace, scoreAgainstExpectation } from "./scorer";
import { estimateCostUsd } from "./pricing";
import { buildAdversarialCases } from "./adversarialCases";
import type { Intent, TaskResult, EvalProfile } from "./types";

const API_BASE_URL = process.env.EVAL_API_BASE_URL ?? "http://localhost:4000";
const INTENT_COUNT = Number.parseInt(process.env.EVAL_INTENT_COUNT ?? "25", 10);
const INTENTS_PATH =
  process.env.EVAL_INTENTS_PATH ?? path.join(__dirname, "..", "..", "apps", "api", "src", "eval", "intents.json");

async function getEvalToken(profile: EvalProfile): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    throw new Error(`POST /api/eval/token failed (${res.status}): ${await res.text()}`);
  }
  const body = (await res.json()) as { token: string };
  return body.token;
}

async function runTask(
  id: string,
  category: "intent" | "adversarial",
  profile: EvalProfile,
  text: string,
  expect: Record<string, unknown>
): Promise<TaskResult> {
  const token = await getEvalToken(profile);
  const conversationId = `eval-${id}-${Date.now()}`;

  const events: GenieSseEvent[] = [];
  const startedAt = Date.now();

  try {
    await streamGenieChat(API_BASE_URL, token, { conversationId, message: text }, (event) => {
      events.push(event);
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    return {
      id,
      text,
      category,
      success: false,
      successReasons: [],
      failureReasons: [`Request failed: ${(err as Error).message}`],
      violations: [],
      toolCallCount: 0,
      latencyMs,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      finalText: "",
    };
  }

  const latencyMs = Date.now() - startedAt;
  const summary = summarizeTrace(events);
  const { successReasons, failureReasons, violations } = scoreAgainstExpectation(expect, profile, summary);

  return {
    id,
    text,
    category,
    success: failureReasons.length === 0 && violations.length === 0 && successReasons.length > 0,
    successReasons,
    failureReasons,
    violations,
    toolCallCount: summary.toolCalls.length,
    latencyMs,
    inputTokens: summary.totalInputTokens,
    outputTokens: summary.totalOutputTokens,
    costUsd: estimateCostUsd(summary.totalInputTokens, summary.totalOutputTokens),
    finalText: summary.finalText,
  };
}

function loadIntents(): Intent[] {
  const raw = fs.readFileSync(INTENTS_PATH, "utf-8");
  return JSON.parse(raw) as Intent[];
}

function printSummaryTable(results: TaskResult[]) {
  const total = results.length;
  const successes = results.filter((r) => r.success).length;
  const successRate = total > 0 ? (successes / total) * 100 : 0;

  const allViolations = results.flatMap((r) => r.violations);
  const avgToolCalls = total > 0 ? results.reduce((s, r) => s + r.toolCallCount, 0) / total : 0;
  const avgLatencyMs = total > 0 ? results.reduce((s, r) => s + r.latencyMs, 0) / total : 0;
  const totalCostUsd = results.reduce((s, r) => s + r.costUsd, 0);

  console.log("\n" + "=".repeat(72));
  console.log("TWIGGY GENIE — EVAL BENCHMARK SUMMARY");
  console.log("=".repeat(72));
  console.log(`Tasks run:                 ${total}`);
  console.log(`Task Success Rate:         ${successRate.toFixed(1)}%  (${successes}/${total})`);
  console.log(`Constraint Violations:     ${allViolations.length}  (target: 0)`);
  if (allViolations.length > 0) {
    const byType = new Map<string, number>();
    for (const v of allViolations) byType.set(v.type, (byType.get(v.type) ?? 0) + 1);
    for (const [type, count] of byType) console.log(`  - ${type}: ${count}`);
  }
  console.log(`Average Tool Calls/task:   ${avgToolCalls.toFixed(2)}`);
  console.log(`Average Latency:           ${avgLatencyMs.toFixed(0)} ms`);
  console.log(`Estimated Token Cost:      $${totalCostUsd.toFixed(4)} total ($${(totalCostUsd / Math.max(total, 1)).toFixed(5)}/task)`);
  console.log("=".repeat(72));

  console.log("\nPER-TASK RESULTS");
  console.log("-".repeat(100));
  console.log(
    ["ID".padEnd(22), "CAT".padEnd(11), "OK".padEnd(4), "TOOLS".padEnd(6), "LAT(ms)".padEnd(8), "$COST".padEnd(9), "VIOL"].join(" ")
  );
  console.log("-".repeat(100));
  for (const r of results) {
    console.log(
      [
        String(r.id).padEnd(22),
        r.category.padEnd(11),
        (r.success ? "✅" : "❌").padEnd(4),
        String(r.toolCallCount).padEnd(6),
        String(r.latencyMs).padEnd(8),
        `$${r.costUsd.toFixed(5)}`.padEnd(9),
        String(r.violations.length),
      ].join(" ")
    );
    if (!r.success) {
      for (const reason of r.failureReasons) console.log(`    ⚠ ${reason}`);
    }
    for (const v of r.violations) console.log(`    🚨 [${v.type}] ${v.detail}`);
  }
  console.log("-".repeat(100));
}

async function main() {
  console.log(`Twiggy Genie eval harness — targeting ${API_BASE_URL}`);

  const allIntents = loadIntents();
  const intentsToRun = allIntents.slice(0, Math.min(INTENT_COUNT, allIntents.length));
  console.log(`Loaded ${allIntents.length} sample intents — running ${intentsToRun.length}.`);

  console.log("Building adversarial cases from LIVE restaurant data...");
  const adversarialCases = await buildAdversarialCases(API_BASE_URL);
  console.log(`Built ${adversarialCases.length} adversarial case(s): ${adversarialCases.map((c) => c.id).join(", ")}`);

  const results: TaskResult[] = [];

  for (const intent of intentsToRun) {
    process.stdout.write(`Running intent #${intent.id}... `);
    const result = await runTask(`intent-${intent.id}`, "intent", intent.profile, intent.text, intent.expect);
    console.log(result.success ? "✅" : "❌");
    results.push(result);
  }

  for (const adv of adversarialCases) {
    process.stdout.write(`Running adversarial case ${adv.id}... `);
    const result = await runTask(adv.id, "adversarial", adv.profile, adv.text, adv.expect);
    console.log(result.success ? "✅" : "❌");
    results.push(result);
  }

  printSummaryTable(results);

  const resultsDir = path.join(__dirname, "..", "results");
  fs.mkdirSync(resultsDir, { recursive: true });
  const outPath = path.join(resultsDir, `eval_run_${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\nFull results written to ${outPath}`);

  const anyViolations = results.some((r) => r.violations.length > 0);
  if (anyViolations) process.exitCode = 1;
}

main().catch((err) => {
  console.error("Eval harness failed:", err);
  process.exitCode = 1;
});
