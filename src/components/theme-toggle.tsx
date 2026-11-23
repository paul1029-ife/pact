"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
const subscribe = (callback: () => void) => {
  window.addEventListener("pact-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("pact-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
};
const snapshot = () =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => "dark");
  const dark = theme === "dark";
  return (
    <button
      className="icon-btn"
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        const value = dark ? "light" : "dark";
        document.documentElement.dataset.theme = value;
        try {
          localStorage.setItem("pact:theme", value);
        } catch {}
        window.dispatchEvent(new Event("pact-theme-change"));
      }}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
