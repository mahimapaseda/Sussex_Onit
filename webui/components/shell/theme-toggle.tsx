"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Theme = "light" | "dark";

/** Light is the default; the choice is stored in localStorage. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const saved = localStorage.getItem("onit-theme") === "dark" ? "dark" : "light";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(saved);
  }, []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("onit-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }

  const Icon = theme === "light" ? Moon : Sun;
  const label = theme === "light" ? "Switch to dark theme" : "Switch to light theme";
  return (
    <Button variant="ghost" onClick={toggle} aria-label={label} title={label} className="px-2.5">
      <Icon aria-hidden className="size-5" />
    </Button>
  );
}
