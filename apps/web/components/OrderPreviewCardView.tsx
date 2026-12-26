"use client";

import { motion } from "framer-motion";
import { ShieldCheck, ShieldAlert, Clock, Store } from "lucide-react";
import type { GenieOrderPreviewCard } from "@/lib/genieChat";

/** The one-click "Confirm & Place Order" preview card (Mandatory Preview-Before-Order) —
 * items, total, ETA, and an explicit allergen-free badge. Nothing is placed automatically. */
export function OrderPreviewCardView({
  preview,
  onConfirm,
  onCancel,
  confirming,
  resolved,
}: {
  preview: GenieOrderPreviewCard;
  onConfirm: () => void;
  onCancel: () => void;
  confirming: boolean;
  resolved: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="card-elevated my-2 overflow-hidden border-2 border-saffron-200 dark:border-saffron-900/50"
    >
      <div className="flex items-center justify-between bg-saffron-50 px-4 py-2.5 dark:bg-saffron-900/20">
        <span className="flex items-center gap-1.5 font-display text-base italic text-saffron-800 dark:text-saffron-200">
          <Store className="h-4 w-4 not-italic" />
          {preview.restaurantName ?? "Your order"}
        </span>
        {preview.allergenFree ? (
          <span className="pill bg-cardamom-100 text-cardamom-700 dark:bg-cardamom-800 dark:text-cardamom-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Allergen-free for you
          </span>
        ) : (
          <span className="pill bg-saffron-100 text-saffron-700 dark:bg-saffron-900/40 dark:text-saffron-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Check allergens
          </span>
        )}
      </div>

      <div className="divide-y divide-border px-4 dark:divide-border-dark">
        {preview.items.map((item, i) => (
          <div key={i} className="flex items-center justify-between py-2 text-sm">
            <span className="text-cardamom-700 dark:text-cardamom-200">
              {item.quantity}× {item.name}
            </span>
            <span className="font-medium text-cardamom-900 dark:text-cardamom-50">₹{item.lineTotal.toFixed(0)}</span>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t border-border px-4 py-3 text-sm text-cardamom-400 dark:border-border-dark">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>₹{preview.subtotal.toFixed(0)}</span>
        </div>
        <div className="flex justify-between">
          <span>Taxes</span>
          <span>₹{preview.taxes.toFixed(0)}</span>
        </div>
        <div className="flex justify-between">
          <span>Delivery fee</span>
          <span>₹{preview.deliveryFee.toFixed(0)}</span>
        </div>
        <div className="flex justify-between pt-1 text-base font-semibold text-cardamom-900 dark:text-cardamom-50">
          <span>Total</span>
          <span>₹{preview.totalAmount.toFixed(0)}</span>
        </div>
        {preview.etaMinutes !== null && (
          <div className="flex items-center gap-1 pt-1 text-xs text-cardamom-400">
            <Clock className="h-3.5 w-3.5" />
            Estimated delivery in {preview.etaMinutes} minutes
          </div>
        )}
      </div>

      {preview.requiresHighValueAck && !resolved && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-lg border border-saffron-300 bg-saffron-50 px-3 py-2 text-xs text-saffron-700 dark:border-saffron-900/50 dark:bg-saffron-900/20 dark:text-saffron-300">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This order is above our high-value threshold — please confirm again to place it.
        </div>
      )}

      {!resolved ? (
        <div className="flex gap-2 border-t border-border px-4 py-3 dark:border-border-dark">
          <button onClick={onConfirm} disabled={confirming} className="btn-primary flex-1">
            {confirming ? "Placing…" : "Confirm & Place Order"}
          </button>
          <button onClick={onCancel} disabled={confirming} className="btn-secondary">
            Cancel
          </button>
        </div>
      ) : (
        <div className="border-t border-border px-4 py-3 text-center text-xs text-cardamom-500 dark:text-cardamom-400 dark:border-border-dark">
          This preview has been resolved.
        </div>
      )}
    </motion.div>
  );
}
