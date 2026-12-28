"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("hf_theme");
    if (saved === "light") {
      document.documentElement.classList.add("light");
      setIsLight(true);
    }
  }, []);

  function toggleTheme() {
    const next = !isLight;
    setIsLight(next);
    if (next) {
      document.documentElement.classList.add("light");
      localStorage.setItem("hf_theme", "light");
    } else {
      document.documentElement.classList.remove("light");
      localStorage.setItem("hf_theme", "dark");
    }
  }

  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle dark/light mode"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hf-border bg-hf-surface text-hf-primary transition-colors hover:bg-hf-surface-hover"
    >
      {isLight ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
