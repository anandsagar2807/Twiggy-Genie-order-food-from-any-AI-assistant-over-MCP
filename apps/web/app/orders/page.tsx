"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { TwiggyMark } from "@/components/TwiggyMark";

export default function OrdersPage() {
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const newOrderId =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("orderId")
      : null;

  useEffect(() => {
    fetchCart();
    fetchOrders();
    const cartTimer = setInterval(fetchCart, 4000);
    const orderTimer = setInterval(fetchOrders, 10000);
    return () => {
      clearInterval(cartTimer);
      clearInterval(orderTimer);
    };
  }, []);

  async function fetchCart() {
    try {
      const { cart: c } = await api.getCart();
      setCart(c);
    } catch {
      // cart empty / not available yet
    }
  }

  async function fetchOrders() {
    try {
      const { orders: o } = await api.listOrders();
      setOrders(o);
    } catch {
      setOrders([]);
    }
  }

  return (
    <div className="min-h-screen bg-alabaster py-8 px-4 sm:px-6 lg:px-8 dark:bg-alabaster-dark">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-sm font-medium text-cardamom-500 hover:text-saffron-600"
          >
            ← Back to Home
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <TwiggyMark className="h-8 w-8 animated" />
          <h1 className="font-display text-xl italic text-cardamom-900 dark:text-cardamom-50">
            Your Cart & Orders
          </h1>
        </div>
      </header>

      <div className="max-w-2xl mx-auto space-y-8">
        <section className="card rounded-2xl p-6 shadow-subtle">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-medium text-cardamom-900 dark:text-cardamom-100">
              Live Cart
            </h2>
            {cart?.items?.length && (
              <button
                onClick={() => api.clearCart()}
                className="text-xs text-saffron-600 hover:text-saffron-800 font-medium"
              >
                Clear cart
              </button>
            )}
          </div>

          {!cart || !cart.items?.length ? (
            <div className="text-center py-12">
              <p className="text-cardamom-400 text-sm">Your cart is empty.</p>
              <p className="mt-2 text-sm text-cardamom-300">
                Add items from the homepage or ask Genie — they’ll show here instantly.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.items.map((item: any) => (
                  <div
                    key={item.dishId}
                    className="flex gap-3 py-2 border-b border-border dark:border-border-dark last:border-0"
                  >
                    <span className="text-sm text-cardamom-600 dark:text-cardamom-400">
                      {item.quantity}x
                    </span>
                    <span className="flex-1 text-sm font-medium text-cardamom-900 dark:text-cardamom-100">
                      {item.name}
                    </span>
                    <span className="text-sm font-mono text-cardamom-800 dark:text-cardamom-300">
                      ₹{(item.unitPrice * item.quantity).toFixed(0)}
                    </span>
                  </div>
                ))}
                <div className="mt-4 pt-4 border-t border-border dark:border-border-dark flex justify-between">
                  <span className="font-medium text-cardamom-900 dark:text-cardamom-100">
                    Total
                  </span>
                  <span className="font-bold text-saffron-700 dark:text-saffron-300">
                    ₹{Number(cart.total ?? cart.subtotal ?? 0).toFixed(0)}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="card rounded-2xl p-6 shadow-subtle">
          <h2 className="font-medium text-cardamom-900 dark:text-cardamom-100 mb-4">
            Order History
          </h2>
          {orders.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-cardamom-400 text-sm">No past orders yet.</p>
              <p className="mt-2 text-sm text-cardamom-300">
                Place an order with Genie to see it here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="flex justify-between items-start py-2 border-b border-border dark:border-border-dark last:border-0"
                >
                  <div>
                    <p className="font-medium text-cardamom-900 dark:text-cardamom-100">
                      Order #{String(o.id).slice(-6)}
                    </p>
                    <p className="text-xs text-cardamom-400">{o.status}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-cardamom-900 dark:text-cardamom-100">
                      ₹{Number(o.totalAmount ?? 0).toFixed(0)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {newOrderId && (
          <div className="mt-6 text-center">
            <p className="text-xs text-saffron-600 font-medium">
              Order #{newOrderId.slice(-6)} placed.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
