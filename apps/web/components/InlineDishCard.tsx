"use client";

import { motion } from "framer-motion";
import { Flame, Leaf, Egg, Beef, Plus } from "lucide-react";

export interface InlineDish {
  name: string;
  price: number;
  spiceLevel?: number;
  vegType?: "veg" | "egg" | "nonveg";
  rating?: number;
}

const VEG_ICON = { veg: Leaf, egg: Egg, nonveg: Beef };

/** An inline, interactive dish card the Genie chat can render alongside its text replies
 * when discussing specific dishes — purely presentational; adding to cart still goes
 * through the agent conversation (typing "add that" / clicking triggers a chat message). */
export function InlineDishCard({ dish, onAdd }: { dish: InlineDish; onAdd?: () => void }) {
  const Icon = dish.vegType ? VEG_ICON[dish.vegType] : Leaf;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="card my-1.5 flex items-center justify-between gap-3 p-3"
    >
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-cardamom-400" />
        <div>
          <p className="text-sm font-medium text-cardamom-800 dark:text-cardamom-100">{dish.name}</p>
          <p className="text-xs text-cardamom-400">
            ₹{dish.price.toFixed(0)}
            {dish.spiceLevel !== undefined && dish.spiceLevel > 0 && (
              <span className="ml-1.5 inline-flex items-center gap-0.5">
                <Flame className="h-3 w-3 text-saffron-500" />
                {dish.spiceLevel}/5
              </span>
            )}
          </p>
        </div>
      </div>
      {onAdd && (
        <button onClick={onAdd} className="btn-secondary !px-2.5 !py-1.5">
          <Plus className="h-3.5 w-3.5" />
        </button>
      )}
    </motion.div>
  );
}
