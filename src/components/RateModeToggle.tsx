"use client";

import { PencilLine, RefreshCw } from "lucide-react";
import type { RateMode } from "@/store/useEstimateStore";
import { cn } from "@/lib/utils";

const MODES = [
  { value: "auto" as const, label: "Auto (live)", icon: RefreshCw },
  { value: "manual" as const, label: "Manual", icon: PencilLine },
];

export default function RateModeToggle({ mode, onChange }: { mode: RateMode; onChange: (mode: RateMode) => void }) {
  return (
    <div role="group" aria-label="Price mode" className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
      {MODES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => mode !== value && onChange(value)}
          className={cn(
            "flex items-center gap-2 px-4 h-10 rounded-lg text-sm font-semibold transition-colors",
            mode === value ? "bg-navy text-white" : "text-slate-600 hover:text-navy"
          )}
        >
          <Icon className="w-4 h-4" /> {label}
        </button>
      ))}
    </div>
  );
}
