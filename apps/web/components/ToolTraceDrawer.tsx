"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronRight, Loader2, CheckCircle2, XCircle, Terminal } from "lucide-react";

export interface ToolTraceEntry {
  toolCallId: string;
  tool: string;
  args: Record<string, unknown>;
  status: "running" | "done" | "error";
  result?: unknown;
  startedAt: number;
  endedAt?: number;
}

/** The "Live MCP Tool Trace" drawer — every search_restaurants/get_menu/add_to_cart/...
 * call the Genie agent makes, shown live with its name, latency, and JSON input/output, in
 * a monospace (JetBrains Mono) presentation befitting a developer-facing trace. */
export function ToolTraceDrawer({ entries }: { entries: ToolTraceEntry[] }) {
  const [open, setOpen] = useState(true);
  if (entries.length === 0) return null;

  const runningCount = entries.filter((e) => e.status === "running").length;

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-border dark:border-border-dark">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 bg-cardamom-50 px-3 py-2 text-left dark:bg-cardamom-900/40"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5 text-cardamom-400" /> : <ChevronRight className="h-3.5 w-3.5 text-cardamom-400" />}
        <Terminal className="h-3.5 w-3.5 text-cardamom-400" />
        <span className="mono-trace font-semibold text-cardamom-600 dark:text-cardamom-300">
          Live MCP Tool Trace
        </span>
        {runningCount > 0 && (
          <span className="pill ml-auto bg-saffron-100 text-saffron-700 dark:bg-saffron-900/40 dark:text-saffron-300">
            {runningCount} running
          </span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-1.5 bg-card p-2 dark:bg-card-dark">
              {entries.map((entry) => (
                <ToolTraceRow key={entry.toolCallId} entry={entry} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToolTraceRow({ entry }: { entry: ToolTraceEntry }) {
  const [expanded, setExpanded] = useState(false);
  const latencyMs = entry.endedAt ? entry.endedAt - entry.startedAt : null;

  return (
    <div className="rounded-lg border border-border bg-alabaster dark:border-border-dark dark:bg-cardamom-900/30">
      <button onClick={() => setExpanded((e) => !e)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        {expanded ? <ChevronDown className="h-3 w-3 text-cardamom-400" /> : <ChevronRight className="h-3 w-3 text-cardamom-400" />}
        <span className="mono-trace font-medium text-cardamom-700 dark:text-cardamom-200">{entry.tool}</span>
        {latencyMs !== null && (
          <span className="mono-trace text-cardamom-400">{latencyMs}ms</span>
        )}
        <span className="ml-auto">
          {entry.status === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin text-saffron-500" />}
          {entry.status === "done" && <CheckCircle2 className="h-3.5 w-3.5 text-cardamom-500" />}
          {entry.status === "error" && <XCircle className="h-3.5 w-3.5 text-saffron-600" />}
        </span>
      </button>
      {expanded && (
        <div className="space-y-1.5 border-t border-border px-3 py-2 dark:border-border-dark">
          <div className="mono-trace">
            <div className="text-cardamom-400">input</div>
            <pre className="mt-0.5 overflow-x-auto rounded-md bg-cardamom-900/5 p-2 text-cardamom-700 dark:bg-white/5 dark:text-cardamom-200">
              {JSON.stringify(entry.args, null, 2)}
            </pre>
          </div>
          {entry.result !== undefined && (
            <div className="mono-trace">
              <div className="text-cardamom-400">output</div>
              <pre className="mt-0.5 max-h-48 overflow-auto rounded-md bg-cardamom-900/5 p-2 text-cardamom-700 dark:bg-white/5 dark:text-cardamom-200">
                {JSON.stringify(entry.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
