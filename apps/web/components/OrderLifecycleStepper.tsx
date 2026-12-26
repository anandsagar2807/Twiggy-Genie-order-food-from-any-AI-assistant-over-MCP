"use client";

import { motion } from "framer-motion";
import { Clock, CheckCircle2, ChefHat, Truck, PackageCheck, XCircle } from "lucide-react";

const STEPS = [
  { key: "PLACED", label: "Placed", icon: Clock },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: ChefHat },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Truck },
  { key: "DELIVERED", label: "Delivered", icon: PackageCheck },
] as const;

/** Live, animated order-lifecycle stepper — advances as `order_status` SSE events arrive. */
export function OrderLifecycleStepper({
  status,
  etaMinutes,
  orderId,
}: {
  status: string;
  etaMinutes?: number;
  orderId: string;
}) {
  if (status === "CANCELLED") {
    return (
      <div className="card flex items-center gap-2 border-saffron-200 bg-saffron-50 p-4 dark:border-saffron-900/50 dark:bg-saffron-900/20">
        <XCircle className="h-5 w-5 text-saffron-600" />
        <div>
          <p className="text-sm font-semibold text-saffron-700 dark:text-saffron-300">Order cancelled</p>
          <p className="font-mono text-xs text-cardamom-400">#{orderId.slice(0, 8)}</p>
        </div>
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((s) => s.key === status);

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-cardamom-800 dark:text-cardamom-100">Order tracker</p>
        <span className="font-mono text-xs text-cardamom-400">#{orderId.slice(0, 8)}</span>
      </div>

      <div className="flex items-center">
        {STEPS.map((step, i) => {
          const Icon = step.icon;
          const isDone = i < currentIndex;
          const isCurrent = i === currentIndex;
          return (
            <div key={step.key} className="flex flex-1 flex-col items-center last:flex-none">
              <div className="flex w-full items-center">
                <motion.div
                  initial={false}
                  animate={{
                    backgroundColor: isDone || isCurrent ? "#D95D24" : "#EAE5DC",
                    scale: isCurrent ? 1.15 : 1,
                  }}
                  transition={{ duration: 0.4 }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <Icon className={`h-4 w-4 ${isDone || isCurrent ? "text-white" : "text-cardamom-400"}`} />
                </motion.div>
                {i < STEPS.length - 1 && (
                  <div className="relative h-0.5 flex-1 overflow-hidden bg-border dark:bg-border-dark">
                    <motion.div
                      initial={false}
                      animate={{ width: isDone ? "100%" : "0%" }}
                      transition={{ duration: 0.5 }}
                      className="absolute inset-y-0 left-0 bg-saffron-500"
                    />
                  </div>
                )}
              </div>
              <span
                className={`mt-1.5 text-[10px] font-medium ${
                  isCurrent ? "text-saffron-600" : isDone ? "text-cardamom-600" : "text-cardamom-300"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      {etaMinutes !== undefined && currentIndex < STEPS.length - 1 && (
        <p className="mt-3 text-center text-xs text-cardamom-400">
          Estimated delivery in <span className="font-semibold text-cardamom-600 dark:text-cardamom-200">{etaMinutes} min</span>
        </p>
      )}
    </div>
  );
}
