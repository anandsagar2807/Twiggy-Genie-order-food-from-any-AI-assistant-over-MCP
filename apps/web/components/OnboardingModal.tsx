"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, MapPin, Leaf, Egg, Beef, Wheat, X, ChevronRight } from "lucide-react";
import { api, CITIES } from "@/lib/api";

const DIETS = [
  { value: "veg", label: "Vegetarian", icon: Leaf },
  { value: "jain", label: "Jain", icon: Leaf },
  { value: "eggetarian", label: "Eggetarian", icon: Egg },
  { value: "nonveg", label: "Non-Vegetarian", icon: Beef },
] as const;

const ALLERGEN_OPTIONS = ["peanut", "tree_nut", "dairy", "egg", "gluten", "soy", "shellfish"];

type Mode = "signup" | "login";

export function OnboardingModal({ onComplete }: { onComplete: () => void }) {
  const [mode, setMode] = useState<Mode>("signup");
  const [step, setStep] = useState(0); // 0 = credentials, 1 = profile (signup only)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState<string>(CITIES[0]);
  const [diet, setDiet] = useState<(typeof DIETS)[number]["value"]>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "login") {
      setLoading(true);
      try {
        const { token } = await api.login(email, password);
        window.localStorage.setItem("tg_token", token);
        onComplete();
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Signup continues to the profile step rather than submitting immediately.
    if (!email || !password || !name) {
      setError("Please fill in your name, email, and password.");
      return;
    }
    setStep(1);
  }

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token } = await api.register({
        email,
        password,
        name,
        address: address || `${city}, India`,
        city,
        diet,
        allergens,
        defaultBudget: budget,
      });
      window.localStorage.setItem("tg_token", token);
      onComplete();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-cardamom-900/40 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="card-elevated relative w-full max-w-md overflow-hidden"
      >
        <div className="bg-gradient-to-br from-saffron-50 to-alabaster px-8 pb-6 pt-8 dark:from-cardamom-800 dark:to-card-dark">
          <Sparkles className="h-7 w-7 text-saffron-500" />
          <h1 className="mt-3 font-display text-3xl italic text-cardamom-900 dark:text-cardamom-50">
            Twiggy Genie
          </h1>
          <p className="mt-1 text-sm text-cardamom-500 dark:text-cardamom-300">
            {step === 0
              ? mode === "signup"
                ? "Create your account to begin."
                : "Welcome back — sign in to continue."
              : "A few details so Genie can look after you."}
          </p>
        </div>

        <div className="px-8 pb-8">
          <AnimatePresence mode="wait">
            {step === 0 ? (
              <motion.form
                key="credentials"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                onSubmit={handleCredentialsSubmit}
                className="space-y-3 pt-2"
              >
                {mode === "signup" && (
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="input-field"
                    required
                  />
                )}
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="input-field"
                  required
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="input-field"
                  required
                  minLength={8}
                />

                {error && <p className="text-sm text-saffron-700">{error}</p>}

                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? "Please wait…" : mode === "signup" ? "Continue" : "Sign in"}
                  {!loading && <ChevronRight className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === "signup" ? "login" : "signup");
                    setError(null);
                  }}
                  className="w-full text-center text-sm text-cardamom-500 hover:text-saffron-600 dark:text-cardamom-300"
                >
                  {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="profile"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                onSubmit={handleProfileSubmit}
                className="space-y-5 pt-2"
              >
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-cardamom-400">
                    <MapPin className="h-3.5 w-3.5" /> City
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {CITIES.map((c) => (
                      <button
                        type="button"
                        key={c}
                        onClick={() => setCity(c)}
                        className={city === c ? "chip-active justify-center" : "chip justify-center"}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-cardamom-400">
                    <Leaf className="h-3.5 w-3.5" /> Diet
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {DIETS.map(({ value, label, icon: Icon }) => (
                      <button
                        type="button"
                        key={value}
                        onClick={() => setDiet(value)}
                        className={`${diet === value ? "chip-active" : "chip"} justify-start`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-cardamom-400">
                    <Wheat className="h-3.5 w-3.5" /> Allergens (tap any that apply)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ALLERGEN_OPTIONS.map((a) => (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={allergens.includes(a) ? "chip-active" : "chip"}
                      >
                        {a.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-cardamom-400">
                    <span>Default budget</span>
                    <span className="font-display text-base normal-case text-saffron-600">₹{budget}</span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={3000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full accent-saffron-500"
                  />
                </div>

                {error && <p className="text-sm text-saffron-700">{error}</p>}

                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={() => setStep(0)} className="btn-secondary">
                    Back
                  </button>
                  <button type="submit" disabled={loading} className="btn-primary flex-1">
                    {loading ? "Creating your account…" : "Enter Twiggy Genie"}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
