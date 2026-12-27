"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { Sparkles, MapPin, Leaf, Egg, Beef, Wheat, X, ChevronRight } from "lucide-react";
import { TwiggyMark } from "./TwiggyMark";
import { api, CITIES } from "@/lib/api";
import { SIGNUP_HERO_PHOTO } from "@/lib/dishPhotos";

const DIETS = [
  { value: "veg", label: "Vegetarian", icon: Leaf },
  { value: "jain", label: "Jain", icon: Leaf },
  { value: "eggetarian", label: "Eggetarian", icon: Egg },
  { value: "nonveg", label: "Non-Vegetarian", icon: Beef },
] as const;

const ALLERGEN_OPTIONS = ["peanut", "tree_nut", "dairy", "egg", "gluten", "soy", "shellfish"];

type Mode = "signup" | "login" | "forgot";

export function OnboardingModal({ onComplete }: { onComplete: () => void }) {
  const [mode, setMode] = useState<Mode>("signup");
  const [step, setStep] = useState(0); // 0 = credentials, 1 = profile (signup only)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot-password flow state. resetLink/resetToken are populated by the
  // forgot-password request itself (no email service is wired in \u2014 the link is shown
  // directly in the UI, see routes/auth.ts's documented rationale) and resetDone flips
  // once the new password has actually been saved.
  const [resetRequested, setResetRequested] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const [newPassword, setNewPassword] = useState("");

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

  async function handleForgotPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await api.forgotPassword(email);
      setResetRequested(true);
      setResetToken(result.resetToken ?? null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (!resetToken) throw new Error("Missing reset token.");
      await api.resetPassword(resetToken, newPassword);
      setResetDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-cardamom-900/40 p-4 backdrop-blur-sm overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="card-elevated relative my-8 grid w-full max-w-4xl grid-cols-1 overflow-hidden lg:grid-cols-[1fr_1fr]"
      >
        {/* Right column (first in DOM for mobile stacking order, moved visually to the
            right on large screens via lg:order-2): a real, warm biryani photo \u2014 the user
            asked for "a good realistic biryani with good coloring" alongside the signup
            form, specifically because Hyderabad (the new default city) is famous for it. */}
        <div className="relative hidden min-h-[520px] lg:order-2 lg:block">
          <Image
            src={SIGNUP_HERO_PHOTO.url}
            alt={SIGNUP_HERO_PHOTO.alt}
            fill
            sizes="50vw"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-cardamom-900/60 via-transparent to-transparent" />
          <p className="absolute bottom-5 left-5 right-5 font-display text-lg italic text-white drop-shadow">
            Hyderabad's own biryani, and five more cities of real menus waiting for you.
          </p>
        </div>

        <div className="flex flex-col lg:order-1">
          <div className="bg-gradient-to-br from-saffron-50 to-alabaster px-8 pb-6 pt-8 dark:from-cardamom-800 dark:to-card-dark">
            <TwiggyMark className="h-9 w-9" />
            <h1 className="mt-3 font-display text-4xl font-semibold italic text-cardamom-950 dark:text-cardamom-50">
              Twiggy
            </h1>
            <p className="mt-1.5 font-display text-sm italic text-saffron-700 dark:text-saffron-300">
              "Small enough to feel like ours, built by hand to feel like yours."
            </p>
            <p className="mt-1 text-sm text-cardamom-500 dark:text-cardamom-300">
              {mode === "forgot"
                ? "Let's get you back into your account."
                : step === 0
                  ? mode === "signup"
                    ? "Create your account to begin."
                    : "Welcome back — sign in to continue."
                  : "A few details so Genie can look after you."}
            </p>
          </div>

          <div className="flex-1 px-8 pb-8">
          <AnimatePresence mode="wait">
            {mode === "forgot" ? (
              <motion.div
                key="forgot"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                className="space-y-3 pt-2"
              >
                {resetDone ? (
                  <>
                    <p className="text-sm text-cardamom-600 dark:text-cardamom-200">
                      Your password has been updated. You can sign in with it now.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setResetRequested(false);
                        setResetDone(false);
                        setResetToken(null);
                        setNewPassword("");
                      }}
                      className="btn-primary w-full"
                    >
                      Back to sign in
                    </button>
                  </>
                ) : resetRequested ? (
                  <form onSubmit={handleResetPasswordSubmit} className="space-y-3">
                    {resetToken ? (
                      <p className="text-sm text-cardamom-600 dark:text-cardamom-200">
                        No email service is connected yet, so here's your reset link directly:
                        set a new password below to finish.
                      </p>
                    ) : (
                      <p className="text-sm text-cardamom-600 dark:text-cardamom-200">
                        If an account exists for that email, you can set a new password below.
                      </p>
                    )}
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password"
                      className="input-field"
                      required
                      minLength={8}
                    />
                    {error && <p className="text-sm text-saffron-700">{error}</p>}
                    <button type="submit" disabled={loading} className="btn-primary w-full">
                      {loading ? "Saving…" : "Set new password"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-3">
                    <p className="text-sm text-cardamom-600 dark:text-cardamom-200">
                      Enter your account email and we'll get you a reset link.
                    </p>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="input-field"
                      required
                    />
                    {error && <p className="text-sm text-saffron-700">{error}</p>}
                    <button type="submit" disabled={loading} className="btn-primary w-full">
                      {loading ? "Please wait…" : "Send reset link"}
                    </button>
                  </form>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setResetRequested(false);
                    setResetDone(false);
                    setResetToken(null);
                    setError(null);
                  }}
                  className="w-full text-center text-sm text-cardamom-500 hover:text-saffron-600 dark:text-cardamom-300"
                >
                  Back to sign in
                </button>
              </motion.div>
            ) : step === 0 ? (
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
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError(null);
                    }}
                    className="w-full text-center text-xs text-cardamom-400 hover:text-saffron-600 dark:text-cardamom-400"
                  >
                    Forgot password?
                  </button>
                )}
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
                    {loading ? "Creating your account…" : "Enter Twiggy"}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
