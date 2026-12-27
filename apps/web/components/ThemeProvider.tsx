"use client";

/**
 * ThemeProvider \u2014 LIGHT MODE ONLY.
 *
 * The app previously supported a dark mode with a user-facing toggle. That toggle has
 * been removed (user request: light-only, matching the "bright" reference design), and
 * this provider now hard-locks the app to light mode rather than just defaulting to it \u2014
 * it never reads prefers-color-scheme and never applies the `dark` class to <html>, so a
 * stale `tg_theme=dark` value left in a browser's localStorage from before this change
 * can no longer switch anything back to dark. There is intentionally no `toggle()` left
 * to call.
 */
import { createContext, useContext, useEffect } from "react";

const ThemeContext = createContext<{ theme: "light" }>({ theme: "light" });

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    window.localStorage.removeItem("tg_theme");
  }, []);

  return <ThemeContext.Provider value={{ theme: "light" }}>{children}</ThemeContext.Provider>;
}
