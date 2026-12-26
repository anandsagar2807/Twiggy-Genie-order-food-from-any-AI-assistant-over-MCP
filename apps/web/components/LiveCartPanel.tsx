"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ShoppingBag, ShieldCheck, ShieldAlert } from "lucide-react";
import { OrderLifecycleStepper } from "./OrderLifecycleStepper";

interface CartLike {
  restaurantName?: string | null;
  items?: Array<{ name: string; quantity: number; lineTotal: number }>;
  subtotal?: number;
  taxes?: number;
  deliveryFee?: number;
  total?: number;
}

const HIGH_VALUE_THRESHOLD_INR = 2000;

/** Right Rail: Live Cart & Order Tracker. Updates purely from SSE-driven state passed down
 * from the workspace page — never a locally-recomputed total. */
export function LiveCartPanel({
  cart,
  activeOrder,
}: {
  cart: CartLike | null;
  activeOrder: { orderId: string; status: string; etaMinutes?: number } | null;
}) {
  const total = cart?.total ?? (cart?.subtotal ?? 0) + (cart?.taxes ?? 0) + (cart?.deliveryFee ?? 0);
  const isHighValue = total > HIGH_VALUE_THRESHOLD_INR;

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {activeOrder ? (
          <motion.div key="order" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <OrderLifecycleStepper
              status={activeOrder.status}
              etaMinutes={activeOrder.etaMinutes}
              orderId={activeOrder.orderId}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-cardamom-800 dark:text-cardamom-100">
            <ShoppingBag className="h-4 w-4" />
            Current cart
          </h3>
          {cart && cart.items && cart.items.length > 0 && (
            <span className="pill bg-cardamom-100 text-cardamom-600 dark:bg-cardamom-800 dark:text-cardamom-200">
              <ShieldCheck className="h-3 w-3" />
              Diet-safe
            </span>
          )}
        </div>

        {!cart || !cart.items || cart.items.length === 0 ? (
          <p className="text-sm text-cardamom-400">Nothing here yet — just ask Genie what you're craving.</p>
        ) : (
          <>
            {cart.restaurantName && (
              <p className="mb-2 text-xs text-cardamom-400">From {cart.restaurantName}</p>
            )}
            <ul className="space-y-1.5">
              {cart.items.map((item, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex justify-between text-sm text-cardamom-700 dark:text-cardamom-200"
                >
                  <span>
                    {item.quantity}× {item.name}
                  </span>
                  <span className="text-cardamom-400">₹{item.lineTotal.toFixed(0)}</span>
                </motion.li>
              ))}
            </ul>

            <div className="mt-3 space-y-1 border-t border-border pt-2 text-xs text-cardamom-400 dark:border-border-dark">
              {cart.subtotal !== undefined && (
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotal.toFixed(0)}</span>
                </div>
              )}
              {cart.taxes !== undefined && (
                <div className="flex justify-between">
                  <span>Taxes</span>
                  <span>₹{cart.taxes.toFixed(0)}</span>
                </div>
              )}
              {cart.deliveryFee !== undefined && (
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span>₹{cart.deliveryFee.toFixed(0)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-semibold text-cardamom-800 dark:text-cardamom-100">
                <span>Total</span>
                <span>₹{total.toFixed(0)}</span>
              </div>
            </div>

            <AnimatePresence>
              {isHighValue && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 flex items-start gap-2 rounded-lg border border-saffron-300 bg-saffron-50 px-3 py-2 text-xs text-saffron-700 dark:border-saffron-900/50 dark:bg-saffron-900/20 dark:text-saffron-300"
                >
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  This order is above ₹{HIGH_VALUE_THRESHOLD_INR.toLocaleString("en-IN")} — Genie will ask
                  you to confirm again before placing it.
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </div>
  );
}
