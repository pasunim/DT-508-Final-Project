"use client";

import { useTheme, type ThemeChoice } from "@/components/ThemeProvider";

const OPTIONS: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: "light", label: "สว่าง", icon: "☀️" },
  { value: "dark", label: "มืด", icon: "🌙" },
  { value: "system", label: "ระบบ", icon: "💻" },
];

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="btn-group theme-toggle" role="group" aria-label="เลือกธีม">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`btn btn-sm ${theme === opt.value ? "btn-primary" : "btn-outline-secondary"}`}
          onClick={() => setTheme(opt.value)}
          aria-pressed={theme === opt.value}
          title={opt.label}
        >
          <span aria-hidden="true">{opt.icon}</span>
          <span className="d-none d-sm-inline ms-1">{opt.label}</span>
        </button>
      ))}
    </div>
  );
}
