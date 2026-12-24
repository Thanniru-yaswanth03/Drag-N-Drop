"use client";

import { useEffect, useState } from "react";

export const ThemeToggle = () => {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    const saved = localStorage.getItem("pm_theme") as "light" | "dark" | null;
    if (saved === "light" || saved === "dark") return saved;
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
    return "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const handleThemeEvent = (e: Event) => {
      const next = (e as CustomEvent<"light" | "dark">).detail;
      if (next === "light" || next === "dark") {
        setTheme(next);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "pm_theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener("pm_theme_change", handleThemeEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("pm_theme_change", handleThemeEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("pm_theme", nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    window.dispatchEvent(new CustomEvent("pm_theme_change", { detail: nextTheme }));
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex items-center gap-1.5 rounded-full border border-[var(--stroke)] bg-[var(--surface-input)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--navy-dark)] shadow-2xs transition hover:border-[var(--accent-amber)] hover:bg-[var(--surface-column)] active:scale-95"
      aria-label="Toggle theme"
    >
      {theme === "light" ? (
        <>
          <span className="text-amber-500">☀️</span> Light
        </>
      ) : (
        <>
          <span className="text-amber-400">🌙</span> Dark
        </>
      )}
    </button>
  );
};
