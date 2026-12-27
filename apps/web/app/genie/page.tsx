"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { motion } from "framer-motion";
import { Send, ArrowLeft, Compass } from "lucide-react";
import { TwiggyMark } from "@/components/TwiggyMark";
import { GenieMessageText } from "@/components/GenieMessageText";
import { streamGenieChat, type GenieOrderPreviewCard } from "@/lib/genieChat";
import { ToolTraceDrawer, type ToolTraceEntry } from "@/components/ToolTraceDrawer";
import { OrderPreviewCardView } from "@/components/OrderPreviewCardView";
import { LiveCartPanel } from "@/components/LiveCartPanel";
import { ExploreDrawer } from "@/components/ExploreDrawer";
import { AuthGate } from "@/components/AuthGate";
import { api, CITIES } from "@/lib/api";

type TimelineItem =
  | { kind: "user_text"; id: string; text: string }
  | { kind: "assistant_text"; id: string; text: string }
  | { kind: "tool_trace"; id: string; entries: ToolTraceEntry[] }
  | { kind: "order_preview"; id: string; preview: GenieOrderPreviewCard; resolved: boolean };

function newId() {
  return Math.random().toString(36).slice(2);
}

const SUGGESTIONS = [
  "I want something spicy under ₹300",
  "Order my usual",
  "Find me a Jain-friendly dinner",
  "Something light and healthy nearby",
];

function GenieWorkspace() {
  const [conversationId] = useState(() => newId());
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [cart, setCart] = useState<any>(null);
  const [activeOrder, setActiveOrder] = useState<{ orderId: string; status: string; etaMinutes?: number } | null>(
    null
  );
  const [confirmingPreviewId, setConfirmingPreviewId] = useState<string | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [userCity, setUserCity] = useState<string>(CITIES[0]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline]);

  useEffect(() => {
    api
      .getProfile()
      .then(({ user }) => {
        if (typeof user.city === "string") setUserCity(user.city);
      })
      .catch(() => {});
  }, []);

  // When arriving from the homepage's "ask about this dish" flow (?ask=<message>), send
  // that message automatically on first load. Only runs once per page load \u2014 a later
  // change to the query param (there isn't one) wouldn't re-trigger it, which is correct:
  // this is a one-time hand-off, not a live-bound prop.
  useEffect(() => {
    const ask = searchParams.get("ask");
    if (ask) send(ask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(message: string) {
    if (!message.trim() || sending) return;
    setSending(true);
    setInput("");

    setTimeline((t) => [...t, { kind: "user_text", id: newId(), text: message }]);

    let assistantTextId: string | null = null;
    let toolTraceId: string | null = null;
    const toolEntries = new Map<string, ToolTraceEntry>();

    try {
      await streamGenieChat({ conversationId, message }, (event) => {
        switch (event.type) {
          case "text_delta": {
            if (!assistantTextId) {
              assistantTextId = newId();
              setTimeline((t) => [...t, { kind: "assistant_text", id: assistantTextId!, text: event.text }]);
            } else {
              setTimeline((t) =>
                t.map((item) =>
                  item.kind === "assistant_text" && item.id === assistantTextId
                    ? { ...item, text: item.text + event.text }
                    : item
                )
              );
            }
            break;
          }
          case "tool_start": {
            if (!toolTraceId) {
              toolTraceId = newId();
              setTimeline((t) => [...t, { kind: "tool_trace", id: toolTraceId!, entries: [] }]);
            }
            toolEntries.set(event.toolCallId, {
              toolCallId: event.toolCallId,
              tool: event.tool,
              args: event.args,
              status: "running",
              startedAt: Date.now(),
            });
            updateTrace();
            break;
          }
          case "tool_end": {
            const existing = toolEntries.get(event.toolCallId);
            if (existing) {
              toolEntries.set(event.toolCallId, {
                ...existing,
                status: event.ok ? "done" : "error",
                result: event.result,
                endedAt: Date.now(),
              });
              updateTrace();
            }
            break;
          }
          case "cart_updated": {
            setCart(event.cart);
            break;
          }
          case "order_preview": {
            setTimeline((t) => [
              ...t,
              { kind: "order_preview", id: newId(), preview: event.preview, resolved: false },
            ]);
            break;
          }
          case "order_status": {
            setActiveOrder({ orderId: event.orderId, status: event.status, etaMinutes: event.etaMinutes });
            if (event.status === "PLACED") {
              setCart(null);
              router.push(`/orders?orderId=${event.orderId}`);
            }
            break;
          }
          case "error": {
            setTimeline((t) => [...t, { kind: "assistant_text", id: newId(), text: `⚠️ ${event.message}` }]);
            break;
          }
          case "done":
            break;
        }
      });
    } catch (err) {
      setTimeline((t) => [...t, { kind: "assistant_text", id: newId(), text: `⚠️ ${(err as Error).message}` }]);
    } finally {
      setSending(false);
    }

    function updateTrace() {
      if (!toolTraceId) return;
      const entries = Array.from(toolEntries.values());
      setTimeline((t) =>
        t.map((item) => (item.kind === "tool_trace" && item.id === toolTraceId ? { ...item, entries } : item))
      );
    }
  }

  function markPreviewResolved(id: string) {
    setTimeline((t) =>
      t.map((item) => (item.kind === "order_preview" && item.id === id ? { ...item, resolved: true } : item))
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-alabaster/80 backdrop-blur-md dark:border-border-dark dark:bg-alabaster-dark/80">
        <div
          className="h-[3px] w-full"
          style={{
            background:
              "linear-gradient(90deg, #D95D24 0%, #EE9B63 25%, #2D3A31 50%, #EE9B63 75%, #D95D24 100%)",
          }}
        />
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-1.5 text-sm font-medium text-cardamom-500 transition-colors hover:text-saffron-600 dark:text-cardamom-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <div className="h-5 w-px bg-border dark:bg-border-dark" />
            <div className="flex items-center gap-2.5">
              <TwiggyMark className="h-8 w-8" animated={false} />
              <span className="font-display text-xl italic text-cardamom-900 dark:text-cardamom-50">
                Ask Genie
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setExploreOpen(true)}
              aria-pressed={exploreOpen}
              className={
                exploreOpen
                  ? "relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-saffron-500 to-saffron-600 px-4 py-2.5 font-medium text-white shadow-elevated ring-2 ring-saffron-200 transition-all dark:ring-saffron-900/50"
                  : "relative inline-flex items-center justify-center gap-2 rounded-xl border-2 border-saffron-300 bg-saffron-50 px-4 py-2.5 font-medium text-saffron-700 shadow-subtle transition-all hover:border-saffron-500 hover:bg-saffron-100 hover:shadow-elevated dark:border-saffron-800 dark:bg-saffron-900/20 dark:text-saffron-300 dark:hover:bg-saffron-900/40"
              }
            >
              <Compass className="h-4 w-4" />
              Explore
              {exploreOpen && (
                <motion.span
                  layoutId="explore-active-dot"
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-cardamom-500 ring-2 ring-alabaster dark:ring-alabaster-dark"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-[65%_1fr]">
        {/* Left / Main (65%): Streaming Genie Chat */}
        <section className="flex min-h-[calc(100vh-140px)] flex-col">
          <div className="card flex-1 space-y-3 overflow-y-auto p-5" style={{ maxHeight: "calc(100vh - 220px)" }}>
            {timeline.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <Image
                  src="/genie-concierge.png"
                  alt="Twiggy Genie concierge"
                  width={64}
                  height={64}
                  className="mb-3 h-16 w-16"
                  priority
                />
                <p className="font-display text-xl italic text-cardamom-700 dark:text-cardamom-200">
                  What are you craving?
                </p>
                <p className="mt-1 max-w-sm text-sm text-cardamom-400">
                  Genie will ask a clarifying question if it needs one, and always shows you
                  a preview before placing anything.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="chip">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {timeline.map((item) => {
              switch (item.kind) {
                case "user_text":
                  return (
                    <div
                      key={item.id}
                      className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-saffron-500 px-4 py-2.5 text-sm text-white shadow-subtle"
                    >
                      {item.text}
                    </div>
                  );
                case "assistant_text":
                  return (
                    <div
                      key={item.id}
                      className="max-w-[90%] rounded-2xl rounded-bl-sm bg-cardamom-50 px-4 py-3 text-sm text-cardamom-800 dark:bg-cardamom-800/60 dark:text-cardamom-100 sm:max-w-[85%]"
                    >
                      <GenieMessageText text={item.text} />
                    </div>
                  );
                case "tool_trace":
                  return <ToolTraceDrawer key={item.id} entries={item.entries} />;
                case "order_preview":
                  return (
                    <OrderPreviewCardView
                      key={item.id}
                      preview={item.preview}
                      resolved={item.resolved}
                      confirming={confirmingPreviewId === item.id}
                      onConfirm={async () => {
                        setConfirmingPreviewId(item.id);
                        markPreviewResolved(item.id);
                        await send("Yes, please place the order.");
                        setConfirmingPreviewId(null);
                      }}
                      onCancel={async () => {
                        markPreviewResolved(item.id);
                        await send("No, don't place that order — cancel it.");
                      }}
                    />
                  );
                default:
                  return null;
              }
            })}
            <div ref={scrollRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Genie for something to eat…"
              disabled={sending}
              className="input-field flex-1"
            />
            <button type="submit" disabled={sending || !input.trim()} className="btn-primary !px-4">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Right Rail (35%): Live Cart & Order Tracker */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <LiveCartPanel cart={cart} activeOrder={activeOrder} />
        </aside>
      </main>

      <ExploreDrawer
        open={exploreOpen}
        onClose={() => setExploreOpen(false)}
        city={userCity}
        onAskGenieAbout={(message) => {
          setExploreOpen(false);
          send(message);
        }}
      />
    </div>
  );
}

export default function GeniePage() {
  return (
    <AuthGate>
      <Suspense fallback={null}>
        <GenieWorkspace />
      </Suspense>
    </AuthGate>
  );
}
