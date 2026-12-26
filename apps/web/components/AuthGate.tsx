"use client";

import { useEffect, useState } from "react";
import { OnboardingModal } from "./OnboardingModal";

/** Gates its children behind a valid tg_token in localStorage, showing the onboarding
 * modal (sign up / sign in + profile) until one exists. Does not validate the token against
 * the API itself — a route that needs the token to actually be valid will surface that via
 * a 401 from the Commerce API / Genie endpoint, same as before this component existed. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    setAuthed(Boolean(window.localStorage.getItem("tg_token")));
    setReady(true);
  }, []);

  if (!ready) return null;

  if (!authed) {
    return <OnboardingModal onComplete={() => setAuthed(true)} />;
  }

  return <>{children}</>;
}
